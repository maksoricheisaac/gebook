import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import { CommissionRuleStatus, PayoutStatus } from '@prisma-client/enums';
import { PrismaService } from '../../prisma/prisma.service';
import type { RlsContext } from '../../prisma/rls-context';
import {
  allocateProviderFee,
  computeDistribution,
  selectRule,
} from './commission';
import type {
  AuthorRevenueResponse,
  AuthorSaleResponse,
} from './dto/statistics.response';

/** Ce dont le figeage a besoin d'une ligne de commande, et rien de plus. */
export interface FreezableItem {
  id: string;
  authorId: string;
  /** Tenant vendeur de cette ligne — porte la portée « règle propre au tenant » (`selectRule`). */
  tenantId: string;
  lineTotal: Prisma.Decimal;
  quantity: number;
}

/** Une somme sur un ensemble vide vaut `null` en SQL, pas zéro. */
function decimalToString(value: Prisma.Decimal | null): string {
  return (value ?? new Prisma.Decimal(0)).toFixed(2);
}

@Injectable()
export class CommissionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Fige la répartition de chaque ligne d'une commande réglée.
   *
   * Appelée **dans la transaction du paiement** : une vente confirmée sans
   * répartition est une erreur comptable, et une répartition sans paiement
   * confirmé serait une créance imaginaire (règle n° 11).
   *
   * Les montants sont écrits, jamais une référence à recalculer : changer une
   * règle plus tard ne touche donc aucune vente passée (règle n° 13), et
   * supprimer la règle laisse les montants intacts grâce au `SET NULL` porté par
   * le schéma (règle n° 14).
   *
   * L'unicité de `order_item_id` interdit une seconde répartition sur la même
   * ligne (règle n° 15) ; comme la transaction n'est atteinte qu'une fois par
   * notification acceptée, un rejeu ne la déclenche jamais.
   */
  async freezeForOrder(
    tx: Prisma.TransactionClient,
    params: {
      items: FreezableItem[];
      /** Frais réellement facturés par le prestataire pour toute la commande. */
      providerFee: Prisma.Decimal;
      soldAt: Date;
    },
  ): Promise<void> {
    if (params.items.length === 0) {
      return;
    }

    // Toutes les règles en vigueur sont chargées une fois : le choix ligne à
    // ligne se fait ensuite en mémoire, par une fonction pure et testable.
    const rules = await tx.commissionRule.findMany({
      where: {
        status: CommissionRuleStatus.active,
        // Une règle supprimée ne prélève plus rien : sans ce critère, la
        // suppression douce laisserait une règle invisible décider de la
        // commission d'une vente (voir `CommissionRule.deletedAt`).
        deletedAt: null,
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: params.soldAt } }],
      },
    });

    // Le type de chaque tenant vendeur (brief §12-15, portée « par type de
    // tenant ») : une seule requête pour toute la commande, quel que soit le
    // nombre de lignes ou de tenants distincts qu'elle contient.
    const tenantIds = [...new Set(params.items.map((item) => item.tenantId))];
    const tenants = await tx.tenant.findMany({
      where: { id: { in: tenantIds } },
      select: { id: true, type: true },
    });
    const tenantTypeById = new Map(tenants.map((t) => [t.id, t.type]));

    const fees = allocateProviderFee(
      params.items.map((item) => item.lineTotal),
      params.providerFee,
    );

    const data = params.items.map((item, index) => {
      const rule = selectRule(
        rules,
        {
          authorId: item.authorId,
          tenantId: item.tenantId,
          tenantType: tenantTypeById.get(item.tenantId) ?? null,
        },
        params.soldAt,
      );
      const distribution = computeDistribution({
        grossAmount: item.lineTotal,
        providerFee: fees[index],
        quantity: item.quantity,
        rule,
      });

      return {
        orderItemId: item.id,
        authorId: item.authorId,
        commissionRuleId: distribution.commissionRuleId,
        grossAmount: distribution.grossAmount,
        providerFee: distribution.providerFee,
        netAfterProviderFee: distribution.netAfterProviderFee,
        gebookCommissionRate: distribution.gebookCommissionRate,
        gebookCommissionAmount: distribution.gebookCommissionAmount,
        authorNetAmount: distribution.authorNetAmount,
        calculatedAt: params.soldAt,
        payoutStatus: PayoutStatus.available,
      };
    });

    await tx.saleDistribution.createMany({ data });
  }

  /** Ventes d'un auteur, de la plus récente à la plus ancienne. */
  async listSales(
    authorId: string,
    query: { page: number; perPage: number },
    ctx: RlsContext,
  ): Promise<{
    data: AuthorSaleResponse[];
    meta: { page: number; perPage: number; total: number; totalPages: number };
  }> {
    const where = { authorId };

    const [total, sales] = await this.prisma.withRlsContext(ctx, (tx) =>
      Promise.all([
        tx.saleDistribution.count({ where }),
        tx.saleDistribution.findMany({
          where,
          include: {
            orderItem: {
              select: {
                workTitle: true,
                formatType: true,
                quantity: true,
                orderNumber: true,
              },
            },
          },
          orderBy: { calculatedAt: 'desc' },
          skip: (query.page - 1) * query.perPage,
          take: query.perPage,
        }),
      ]),
    );

    return {
      data: sales.map((sale) => ({
        id: sale.id,
        orderNumber: sale.orderItem.orderNumber,
        workTitle: sale.orderItem.workTitle,
        formatType: sale.orderItem.formatType,
        quantity: sale.orderItem.quantity,
        grossAmount: sale.grossAmount.toFixed(2),
        providerFee: sale.providerFee.toFixed(2),
        gebookCommissionAmount: sale.gebookCommissionAmount.toFixed(2),
        authorNetAmount: sale.authorNetAmount.toFixed(2),
        payoutStatus: sale.payoutStatus,
        soldAt: sale.calculatedAt.toISOString(),
      })),
      meta: {
        page: query.page,
        perPage: query.perPage,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.perPage)),
      },
    };
  }

  /**
   * Revenus cumulés d'un auteur.
   *
   * Les totaux sont demandés à PostgreSQL plutôt que reconstitués en mémoire :
   * additionner des `Decimal` page par page finirait par diverger, et la base
   * sait le faire exactement.
   */
  async revenue(
    authorId: string,
    ctx: RlsContext,
  ): Promise<AuthorRevenueResponse> {
    const [totals, pending, available] = await this.prisma.withRlsContext(
      ctx,
      (tx) =>
        Promise.all([
          tx.saleDistribution.aggregate({
            where: { authorId, payoutStatus: { not: 'cancelled' } },
            _sum: {
              grossAmount: true,
              gebookCommissionAmount: true,
              authorNetAmount: true,
            },
            _count: true,
          }),
          tx.saleDistribution.aggregate({
            where: { authorId, payoutStatus: 'pending' },
            _sum: { authorNetAmount: true },
          }),
          tx.saleDistribution.aggregate({
            where: { authorId, payoutStatus: 'available' },
            _sum: { authorNetAmount: true },
          }),
        ]),
    );

    return {
      salesCount: totals._count,
      grossTotal: decimalToString(totals._sum.grossAmount),
      commissionTotal: decimalToString(totals._sum.gebookCommissionAmount),
      netTotal: decimalToString(totals._sum.authorNetAmount),
      pendingPayout: decimalToString(pending._sum.authorNetAmount),
      availableBalance: decimalToString(available._sum.authorNetAmount),
    };
  }

  /**
   * Retrouve la fiche auteur liée à un compte utilisateur authentifié.
   *
   * `findFirst`, pas `findUnique` : un même utilisateur peut disposer d'un profil
   * auteur dans plusieurs tenants.
   */
  async authorIdForUser(userId: string): Promise<string> {
    const author = await this.prisma.author.findFirst({
      // Une fiche auteur supprimée ne donne plus accès à l'espace auteur.
      where: { userId, deletedAt: null },
      select: { id: true },
    });

    if (!author) {
      throw new ForbiddenException(
        'Aucune fiche d’auteur n’est rattachée à votre compte.',
      );
    }

    return author.id;
  }
}

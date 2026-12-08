import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildRlsContext, type RlsContext } from '../../prisma/rls-context';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import {
  TENANT_FINANCE_ROLES,
  type TenantContext,
} from '@modules/tenants/tenant-context';
import type { DateRangeQuery } from './dto/date-range.query';
import type {
  PlatformStatisticsResponse,
  RevenueTimeseriesPoint,
  TenantStatisticsResponse,
} from './dto/statistics.response';

/** Plafond de points renvoyés : une période personnalisée trop large dégrade
 * le graphe (des centaines de points) avant d'être utile — 366 couvre large
 * (le mois glissant, l'année entière) sans exposer une requête arbitrairement
 * coûteuse. */
const MAX_TIMESERIES_DAYS = 366;

/**
 * Résout une période demandée en bornes concrètes, par défaut les 30 derniers
 * jours — reprend le défaut historique de `revenueTimeseries()` plutôt que
 * d'imposer une période obligatoire à tous les appelants existants.
 */
function resolveDateRange(query?: DateRangeQuery): { from: Date; to: Date } {
  const to = query?.to ? new Date(query.to) : new Date();
  const from = query?.from
    ? new Date(query.from)
    : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { from, to };
}

/** Aligné sur la policy RLS `sale_distributions_select` (owner/admin/finance, ou platform_admin). */
function assertCanViewTenantFinance(tenant: TenantContext): string {
  if (tenant.isPlatformAdmin) {
    if (!tenant.tenantId) {
      throw new ForbiddenException(
        "Sélectionnez d'abord une maison d'édition active.",
      );
    }
    return tenant.tenantId;
  }
  if (
    !tenant.tenantId ||
    !tenant.role ||
    !TENANT_FINANCE_ROLES.includes(tenant.role)
  ) {
    throw new ForbiddenException(
      'Votre rôle ne permet pas de consulter les ventes de cet espace.',
    );
  }
  return tenant.tenantId;
}

function toDateKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function fillMissingDays(
  byDay: Map<string, string>,
  from: Date,
  to: Date,
): RevenueTimeseriesPoint[] {
  const points: RevenueTimeseriesPoint[] = [];
  const start = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()),
  );
  const end = new Date(
    Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()),
  );

  for (
    let day = start, count = 0;
    day <= end && count < MAX_TIMESERIES_DAYS;
    day = new Date(day.getTime() + 24 * 60 * 60 * 1000), count += 1
  ) {
    const key = toDateKey(day);
    points.push({ date: key, revenueCollected: byDay.get(key) ?? '0.00' });
  }

  return points;
}

/** Une somme sur un ensemble vide vaut `null` en SQL, pas zéro. */
function decimalToString(value: Prisma.Decimal | null): string {
  return (value ?? new Prisma.Decimal(0)).toFixed(2);
}

@Injectable()
export class RevenueStatisticsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Chiffres de la plateforme, tous comptés en base.
   *
   * `AdminCommissionsController` est `@Roles('admin')` : platform_admin garanti.
   * `publishedWorks`/`activeAuthors`/`readers`/`pendingPayout` restent des
   * états actuels, jamais scopés par période ; seuls les chiffres datés
   * (`paidOrders`, `revenueCollected`, `commissionTotal`, `authorNetTotal`) se
   * recalculent avec `range`.
   */
  async platformStatistics(
    range?: DateRangeQuery,
  ): Promise<PlatformStatisticsResponse> {
    const ctx: RlsContext = {
      userId: null,
      tenantId: null,
      isPlatformAdmin: true,
    };
    const { from, to } = resolveDateRange(range);

    const [
      publishedWorks,
      activeAuthors,
      paidOrders,
      readers,
      collected,
      distributions,
      pending,
      available,
    ] = await this.prisma.withRlsContext(ctx, (tx) =>
      Promise.all([
        tx.work.count({ where: { status: 'published', deletedAt: null } }),
        tx.author.count({ where: { status: 'active' } }),
        tx.payment.count({
          where: { status: 'successful', paidAt: { gte: from, lte: to } },
        }),
        tx.user.count(),
        tx.payment.aggregate({
          where: { status: 'successful', paidAt: { gte: from, lte: to } },
          _sum: { paidAmount: true },
        }),
        // Phase 7 : `cancelled` (remboursement) exclu — une ligne annulée ne
        // doit plus compter dans la commission ou le net encaissés, même
        // pour la période où elle avait été figée à l'origine.
        tx.saleDistribution.aggregate({
          where: {
            calculatedAt: { gte: from, lte: to },
            payoutStatus: { not: 'cancelled' },
          },
          _sum: { gebookCommissionAmount: true, authorNetAmount: true },
        }),
        tx.saleDistribution.aggregate({
          where: { payoutStatus: 'pending' },
          _sum: { authorNetAmount: true },
        }),
        tx.saleDistribution.aggregate({
          where: { payoutStatus: 'available' },
          _sum: { authorNetAmount: true },
        }),
      ]),
    );

    return {
      publishedWorks,
      activeAuthors,
      paidOrders,
      readers,
      revenueCollected: decimalToString(collected._sum.paidAmount),
      commissionTotal: decimalToString(
        distributions._sum.gebookCommissionAmount,
      ),
      authorNetTotal: decimalToString(distributions._sum.authorNetAmount),
      pendingPayout: decimalToString(pending._sum.authorNetAmount),
      availableBalance: decimalToString(available._sum.authorNetAmount),
    };
  }

  /**
   * Chiffres de vente d'UN tenant.
   *
   * Contrairement à `platformStatistics()`, il ne peut pas sommer
   * `Payment.paidAmount` : une commande peut contenir des lignes de plusieurs
   * tenants (`order_items.tenant_id`, brief §17), donc un paiement n'est pas
   * attribuable à un seul tenant.
   */
  async tenantStatistics(
    admin: AuthenticatedUser,
    tenant: TenantContext,
    range?: DateRangeQuery,
  ): Promise<TenantStatisticsResponse> {
    const tenantId = assertCanViewTenantFinance(tenant);
    const { from, to } = resolveDateRange(range);

    const [
      publishedWorks,
      activeAuthors,
      distributions,
      pending,
      available,
      counts,
    ] = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenantId),
      (tx) =>
        Promise.all([
          tx.work.count({
            where: { tenantId, status: 'published', deletedAt: null },
          }),
          tx.author.count({ where: { tenantId, status: 'active' } }),
          tx.saleDistribution.aggregate({
            where: {
              orderItem: { tenantId },
              calculatedAt: { gte: from, lte: to },
              payoutStatus: { not: 'cancelled' },
            },
            _sum: {
              grossAmount: true,
              gebookCommissionAmount: true,
              authorNetAmount: true,
            },
            _count: true,
          }),
          tx.saleDistribution.aggregate({
            where: { orderItem: { tenantId }, payoutStatus: 'pending' },
            _sum: { authorNetAmount: true },
          }),
          tx.saleDistribution.aggregate({
            where: { orderItem: { tenantId }, payoutStatus: 'available' },
            _sum: { authorNetAmount: true },
          }),
          tx.$queryRaw<{ orders_count: number; readers_count: number }[]>`
            SELECT
              COUNT(DISTINCT oi.order_id)::int AS orders_count,
              COUNT(DISTINCT o.user_id)::int AS readers_count
            FROM sale_distributions sd
            JOIN order_items oi ON oi.id = sd.order_item_id
            JOIN orders o ON o.id = oi.order_id
            WHERE oi.tenant_id = ${tenantId}
              AND sd.calculated_at >= ${from}
              AND sd.calculated_at <= ${to}
          `,
        ]),
    );

    return {
      publishedWorks,
      activeAuthors,
      salesCount: distributions._count,
      ordersCount: counts[0]?.orders_count ?? 0,
      readersCount: counts[0]?.readers_count ?? 0,
      revenueCollected: decimalToString(distributions._sum.grossAmount),
      commissionTotal: decimalToString(
        distributions._sum.gebookCommissionAmount,
      ),
      authorNetTotal: decimalToString(distributions._sum.authorNetAmount),
      pendingPayout: decimalToString(pending._sum.authorNetAmount),
      availableBalance: decimalToString(available._sum.authorNetAmount),
    };
  }

  /** Encaissé par jour, sur la période demandée (30 derniers jours par défaut). */
  async revenueTimeseries(
    range?: DateRangeQuery,
  ): Promise<RevenueTimeseriesPoint[]> {
    const ctx: RlsContext = {
      userId: null,
      tenantId: null,
      isPlatformAdmin: true,
    };
    const { from, to } = resolveDateRange(range);

    const rows = await this.prisma.withRlsContext(
      ctx,
      (tx) =>
        tx.$queryRaw<{ day: Date; total: Prisma.Decimal }[]>`
        SELECT date_trunc('day', "paid_at") AS day, SUM("paid_amount") AS total
        FROM payments
        WHERE status = 'successful'
          AND paid_at >= ${from}
          AND paid_at <= ${to}
        GROUP BY 1
        ORDER BY 1
      `,
    );

    const byDay = new Map(
      rows.map((row) => [toDateKey(row.day), decimalToString(row.total)]),
    );

    return fillMissingDays(byDay, from, to);
  }

  /** Part revenant à l'auteur, par jour, sur la période demandée. */
  async authorRevenueTimeseries(
    authorId: string,
    ctx: RlsContext,
    range?: DateRangeQuery,
  ): Promise<RevenueTimeseriesPoint[]> {
    const { from, to } = resolveDateRange(range);

    const rows = await this.prisma.withRlsContext(
      ctx,
      (tx) =>
        tx.$queryRaw<{ day: Date; total: Prisma.Decimal }[]>`
        SELECT date_trunc('day', calculated_at) AS day, SUM(author_net_amount) AS total
        FROM sale_distributions
        WHERE author_id = ${authorId}
          AND payout_status != 'cancelled'
          AND calculated_at >= ${from}
          AND calculated_at <= ${to}
        GROUP BY 1
        ORDER BY 1
      `,
    );

    const byDay = new Map(
      rows.map((row) => [toDateKey(row.day), decimalToString(row.total)]),
    );

    return fillMissingDays(byDay, from, to);
  }

  /** Encaissé par jour pour UN tenant, sur la période demandée. */
  async tenantRevenueTimeseries(
    admin: AuthenticatedUser,
    tenant: TenantContext,
    range?: DateRangeQuery,
  ): Promise<RevenueTimeseriesPoint[]> {
    const tenantId = assertCanViewTenantFinance(tenant);
    const { from, to } = resolveDateRange(range);

    const rows = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenantId),
      (tx) =>
        tx.$queryRaw<{ day: Date; total: Prisma.Decimal }[]>`
        SELECT date_trunc('day', sd.calculated_at) AS day, SUM(sd.gross_amount) AS total
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE oi.tenant_id = ${tenantId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
        GROUP BY 1
        ORDER BY 1
      `,
    );

    const byDay = new Map(
      rows.map((row) => [toDateKey(row.day), decimalToString(row.total)]),
    );

    return fillMissingDays(byDay, from, to);
  }
}

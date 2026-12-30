import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildRlsContext, type RlsContext } from '../../prisma/rls-context';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import {
  TENANT_FINANCE_ROLES,
  type TenantContext,
} from '@common/tenancy/tenant-context';
import {
  PaginatedResponse,
  paginationMeta,
  paginationSlice,
} from '@common/pagination/pagination.query';
import type { DateRangeQuery } from './dto/date-range.query';
import type { WorkSalesQuery } from './dto/work-sales.query';
import type {
  PlatformStatisticsResponse,
  RevenueTimeseriesPoint,
  SalesTimeseriesPoint,
  TenantAuthorSalesResponse,
  TenantFormatSalesResponse,
  TenantStatisticsResponse,
  TenantWorkSalesResponse,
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

/** Même remplissage que `fillMissingDays`, pour une série d’entiers. */
function fillMissingUnitDays(
  byDay: Map<string, number>,
  from: Date,
  to: Date,
): SalesTimeseriesPoint[] {
  const points: SalesTimeseriesPoint[] = [];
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
    points.push({ date: key, unitsSold: byDay.get(key) ?? 0 });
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
        tx.author.count({ where: { status: 'active', deletedAt: null } }),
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
          tx.author.count({
            where: { tenantId, status: 'active', deletedAt: null },
          }),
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
  /**
   * Ventes agrégées par œuvre, pour l'espace actif (tâche B12b).
   *
   * Jointure `sale_distributions` × `order_items` : les montants vivent sur la
   * distribution, les exemplaires et les libellés sur la ligne de commande.
   * Prisma ne sait pas trier sur un agrégat de relation, donc l'agrégation est
   * écrite en SQL — comme la série temporelle juste au-dessus.
   *
   * Le titre et la signature sont ceux figés à l'achat : une œuvre renommée
   * depuis garde ses ventes sous son ancien titre, et une œuvre supprimée du
   * catalogue reste comptée.
   */
  async tenantWorkSales(
    admin: AuthenticatedUser,
    tenant: TenantContext,
    query: WorkSalesQuery,
  ): Promise<PaginatedResponse<TenantWorkSalesResponse>> {
    const tenantId = assertCanViewTenantFinance(tenant);
    const { from, to } = resolveDateRange(query);
    const { skip, take } = paginationSlice(query);

    const [countRows, rows] = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenantId),
      (tx) =>
        Promise.all([
          // Le total porte sur le nombre d'ŒUVRES distinctes vendues, pas sur
          // le nombre de répartitions : c'est ce que compte une ligne du
          // tableau.
          tx.$queryRaw<{ total: bigint }[]>`
        SELECT COUNT(DISTINCT oi.work_id) AS total
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE oi.tenant_id = ${tenantId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
      `,
          tx.$queryRaw<
            {
              work_id: string;
              work_title: string;
              author_name: string;
              units: bigint;
              gross: Prisma.Decimal;
              fee: Prisma.Decimal;
              commission: Prisma.Decimal;
              net: Prisma.Decimal;
            }[]
          >`
        SELECT oi.work_id,
               MAX(oi.work_title) AS work_title,
               MAX(oi.author_name) AS author_name,
               SUM(oi.quantity) AS units,
               SUM(sd.gross_amount) AS gross,
               SUM(sd.provider_fee) AS fee,
               SUM(sd.gebook_commission_amount) AS commission,
               SUM(sd.author_net_amount) AS net
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE oi.tenant_id = ${tenantId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
        GROUP BY oi.work_id
        ORDER BY units DESC, work_title ASC
        LIMIT ${take} OFFSET ${skip}
      `,
        ]),
    );

    return {
      data: rows.map((row) => ({
        workId: row.work_id,
        workTitle: row.work_title,
        authorName: row.author_name,
        unitsSold: Number(row.units),
        grossTotal: decimalToString(row.gross),
        providerFeeTotal: decimalToString(row.fee),
        commissionTotal: decimalToString(row.commission),
        netTotal: decimalToString(row.net),
      })),
      meta: paginationMeta(
        query.page,
        query.perPage,
        Number(countRows[0]?.total ?? 0),
      ),
    };
  }

  /** Exemplaires et ventes brutes par format, pour l'espace actif (B12b). */
  async tenantFormatSales(
    admin: AuthenticatedUser,
    tenant: TenantContext,
    range?: DateRangeQuery,
  ): Promise<TenantFormatSalesResponse[]> {
    const tenantId = assertCanViewTenantFinance(tenant);
    const { from, to } = resolveDateRange(range);

    const rows = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenantId),
      (tx) =>
        tx.$queryRaw<
          { format_type: string; units: bigint; gross: Prisma.Decimal }[]
        >`
        SELECT oi.format_type,
               SUM(oi.quantity) AS units,
               SUM(sd.gross_amount) AS gross
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE oi.tenant_id = ${tenantId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
        GROUP BY oi.format_type
        ORDER BY units DESC
      `,
    );

    return rows.map((row) => ({
      formatType: row.format_type,
      unitsSold: Number(row.units),
      grossTotal: decimalToString(row.gross),
    }));
  }

  /**
   * Ventes agrégées par auteur de l'espace actif (B12b).
   *
   * Groupées sur `order_items.author_id` : un auteur sans aucune vente sur la
   * période n'apparaît pas — c'est à l'appelant de joindre la liste des
   * auteurs s'il veut les montrer tous, avec un zéro honnête.
   */
  async tenantAuthorSales(
    admin: AuthenticatedUser,
    tenant: TenantContext,
    query: WorkSalesQuery,
  ): Promise<PaginatedResponse<TenantAuthorSalesResponse>> {
    const tenantId = assertCanViewTenantFinance(tenant);
    const { from, to } = resolveDateRange(query);
    const { skip, take } = paginationSlice(query);

    const [countRows, rows] = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenantId),
      (tx) =>
        Promise.all([
          tx.$queryRaw<{ total: bigint }[]>`
        SELECT COUNT(DISTINCT oi.author_id) AS total
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE oi.tenant_id = ${tenantId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
      `,
          tx.$queryRaw<
            {
              author_id: string;
              author_name: string;
              units: bigint;
              gross: Prisma.Decimal;
            }[]
          >`
        SELECT oi.author_id,
               MAX(oi.author_name) AS author_name,
               SUM(oi.quantity) AS units,
               SUM(sd.gross_amount) AS gross
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE oi.tenant_id = ${tenantId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
        GROUP BY oi.author_id
        ORDER BY units DESC, author_name ASC
        LIMIT ${take} OFFSET ${skip}
      `,
        ]),
    );

    return {
      data: rows.map((row) => ({
        authorId: row.author_id,
        authorName: row.author_name,
        unitsSold: Number(row.units),
        grossTotal: decimalToString(row.gross),
      })),
      meta: paginationMeta(
        query.page,
        query.perPage,
        Number(countRows[0]?.total ?? 0),
      ),
    };
  }

  /**
   * Exemplaires vendus jour par jour (B12b).
   *
   * Distincte de `tenantRevenueTimeseries` : le document valide trace deux
   * courbes différentes — l'encaissement sur la vue d'ensemble, les
   * exemplaires sur « Performances ». Les mêlerait qui voudrait, mais 3 000
   * FCFA et 3 exemplaires ne se lisent pas sur la même échelle.
   */
  async tenantSalesTimeseries(
    admin: AuthenticatedUser,
    tenant: TenantContext,
    range?: DateRangeQuery,
  ): Promise<SalesTimeseriesPoint[]> {
    const tenantId = assertCanViewTenantFinance(tenant);
    const { from, to } = resolveDateRange(range);

    const rows = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenantId),
      (tx) =>
        tx.$queryRaw<{ day: Date; units: bigint }[]>`
        SELECT date_trunc('day', sd.calculated_at) AS day, SUM(oi.quantity) AS units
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
      rows.map((row) => [toDateKey(row.day), Number(row.units)]),
    );
    return fillMissingUnitDays(byDay, from, to);
  }
  /**
   * Ventes agrégées par œuvre pour UN auteur (tâche B12b, versant auteur).
   *
   * Même agrégation que `tenantWorkSales`, scopée sur `sale_distributions.author_id`
   * : un auteur voit ses propres ventes, y compris celles publiées sous un
   * autre espace, et jamais celles d'un confrère du même espace.
   */
  async authorWorkSales(
    authorId: string,
    ctx: RlsContext,
    query: WorkSalesQuery,
  ): Promise<PaginatedResponse<TenantWorkSalesResponse>> {
    const { from, to } = resolveDateRange(query);
    const { skip, take } = paginationSlice(query);

    const [countRows, rows] = await this.prisma.withRlsContext(ctx, (tx) =>
      Promise.all([
        tx.$queryRaw<{ total: bigint }[]>`
        SELECT COUNT(DISTINCT oi.work_id) AS total
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE sd.author_id = ${authorId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
      `,
        tx.$queryRaw<
          {
            work_id: string;
            work_title: string;
            author_name: string;
            units: bigint;
            gross: Prisma.Decimal;
            fee: Prisma.Decimal;
            commission: Prisma.Decimal;
            net: Prisma.Decimal;
          }[]
        >`
        SELECT oi.work_id,
               MAX(oi.work_title) AS work_title,
               MAX(oi.author_name) AS author_name,
               SUM(oi.quantity) AS units,
               SUM(sd.gross_amount) AS gross,
               SUM(sd.provider_fee) AS fee,
               SUM(sd.gebook_commission_amount) AS commission,
               SUM(sd.author_net_amount) AS net
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE sd.author_id = ${authorId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
        GROUP BY oi.work_id
        ORDER BY units DESC, work_title ASC
        LIMIT ${take} OFFSET ${skip}
      `,
      ]),
    );

    return {
      data: rows.map((row) => ({
        workId: row.work_id,
        workTitle: row.work_title,
        authorName: row.author_name,
        unitsSold: Number(row.units),
        grossTotal: decimalToString(row.gross),
        providerFeeTotal: decimalToString(row.fee),
        commissionTotal: decimalToString(row.commission),
        netTotal: decimalToString(row.net),
      })),
      meta: paginationMeta(
        query.page,
        query.perPage,
        Number(countRows[0]?.total ?? 0),
      ),
    };
  }

  /** Exemplaires vendus jour par jour pour UN auteur (B12b). */
  async authorSalesTimeseries(
    authorId: string,
    ctx: RlsContext,
    range?: DateRangeQuery,
  ): Promise<SalesTimeseriesPoint[]> {
    const { from, to } = resolveDateRange(range);

    const rows = await this.prisma.withRlsContext(
      ctx,
      (tx) =>
        tx.$queryRaw<{ day: Date; units: bigint }[]>`
        SELECT date_trunc('day', sd.calculated_at) AS day, SUM(oi.quantity) AS units
        FROM sale_distributions sd
        JOIN order_items oi ON oi.id = sd.order_item_id
        WHERE sd.author_id = ${authorId}
          AND sd.payout_status != 'cancelled'
          AND sd.calculated_at >= ${from}
          AND sd.calculated_at <= ${to}
        GROUP BY 1
        ORDER BY 1
      `,
    );

    const byDay = new Map(
      rows.map((row) => [toDateKey(row.day), Number(row.units)]),
    );
    return fillMissingUnitDays(byDay, from, to);
  }
}

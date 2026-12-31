"use client";

import { useState } from "react";

import {
  AdminPanel,
  AdminStatCard,
  AdminStatGrid,
} from "@/src/components/admin/shell/admin-page";
import {
  DateRangePicker,
  rangeForPreset,
  type DateRange,
} from "@/src/components/admin/shell/date-range-picker";
import { SalesChart } from "@/src/components/admin/shell/sales-chart";
import { Button } from "@gebook/shared/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@gebook/shared/ui/states";
import { FORMAT_LABELS } from "@gebook/shared/utils/format";
import { formatPrice } from "@gebook/shared/utils/format";
import type { TenantFormatSales, TenantWorkSales } from "@gebook/shared/domain/api-types";
import {
  useTenantFormatSales,
  useTenantSalesTimeseries,
  useTenantWorkSales,
} from "./use-tenant-sales";

/**
 * « Performances commerciales » de l'espace éditeur.
 *
 * Trois lectures des mêmes ventes : dans le temps, par œuvre, par format.
 * Toutes viennent des répartitions réellement calculées lors d'un paiement
 * confirmé (`sale_distributions`) — jamais d'une commande en attente, qui
 * n'est pas une vente.
 *
 * Le document validé trace un histogramme mensuel ; la période est ici celle
 * que choisit l'utilisateur, et le pas reste le jour : agréger par mois une
 * période de sept jours n'afficherait qu'une barre.
 */
export function TenantPerformance() {
  const [range, setRange] = useState<DateRange>(() => rangeForPreset("30d"));

  const timeseries = useTenantSalesTimeseries(range);
  const works = useTenantWorkSales(range);
  const formats = useTenantFormatSales(range);

  /*
   * Exemplaires et ventes brutes se somment sur la série temporelle et les
   * formats, qui couvrent la période entière — et non sur « Par œuvre », qui
   * depuis la pagination n'en montre qu'une page. `titlesSold` vient de
   * `meta.total` : c'est exactement le nombre d'œuvres distinctes vendues.
   */
  const totalUnits = (timeseries.data ?? []).reduce(
    (sum, point) => sum + point.unitsSold,
    0,
  );
  const totalGross = (formats.data ?? []).reduce(
    (sum, row) => sum + Number(row.grossTotal),
    0,
  );
  const titlesSold = works.data?.meta.total ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-end gap-3">
        <DateRangePicker value={range} onChange={setRange} />
      </div>

      <AdminStatGrid columns={3}>
        <AdminStatCard
          label="Exemplaires vendus"
          value={works.isLoading ? "—" : totalUnits}
          hint="sur la période choisie"
        />
        <AdminStatCard
          label="Ventes brutes"
          value={works.isLoading ? "—" : formatPrice(totalGross.toFixed(2))}
          hint="avant frais et commission"
        />
        <AdminStatCard
          label="Titres vendus"
          value={works.isLoading ? "—" : titlesSold}
          hint="œuvres ayant trouvé au moins un lecteur"
        />
      </AdminStatGrid>

      <AdminPanel
        title="Exemplaires vendus"
        description="Jour par jour, sur la période choisie."
      >
        {timeseries.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : timeseries.isError ? (
          <ErrorState description="Le graphe des ventes n’a pas pu être chargé.">
            <Button variant="outline" onClick={() => void timeseries.refetch()}>
              Réessayer
            </Button>
          </ErrorState>
        ) : (
          <SalesChart data={timeseries.data ?? []} />
        )}
      </AdminPanel>

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminPanel title="Par œuvre" description="De la plus vendue à la moins vendue.">
          <WorkBreakdown
            rows={works.data?.data ?? []}
            isLoading={works.isLoading}
            isError={works.isError}
            onRetry={() => void works.refetch()}
            total={totalUnits}
          />
        </AdminPanel>

        <AdminPanel title="Par format" description="Répartition des exemplaires vendus.">
          <FormatBreakdown
            rows={formats.data ?? []}
            isLoading={formats.isLoading}
            isError={formats.isError}
            onRetry={() => void formats.refetch()}
          />
        </AdminPanel>
      </div>
    </div>
  );
}

/** Part d'un total, bornée : une barre ne dépasse jamais sa piste. */
function share(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

function WorkBreakdown({
  rows,
  isLoading,
  isError,
  onRetry,
  total,
}: {
  rows: TenantWorkSales[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  total: number;
}) {
  if (isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (isError) {
    return (
      <ErrorState description="La répartition par œuvre n’a pas pu être chargée.">
        <Button variant="outline" onClick={onRetry}>
          Réessayer
        </Button>
      </ErrorState>
    );
  }
  if (rows.length === 0) {
    return (
      <EmptyState
        title="Aucune vente sur la période"
        description="Élargissez la période pour voir vos meilleures ventes."
      />
    );
  }

  return (
    <ul className="space-y-3">
      {rows.slice(0, 8).map((row) => (
        <li key={row.workId}>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-secondary truncate text-sm font-medium">
              {row.workTitle}
            </span>
            <span className="text-secondary tnum shrink-0 text-sm font-semibold">
              {row.unitsSold}
            </span>
          </div>
          <div className="bg-paper-100 mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
            <div
              className="bg-secondary h-full rounded-full"
              style={{ width: `${share(row.unitsSold, total)}%` }}
            />
          </div>
          <p className="type-secondary mt-1">
            {row.authorName} · {formatPrice(row.grossTotal)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function FormatBreakdown({
  rows,
  isLoading,
  isError,
  onRetry,
}: {
  rows: TenantFormatSales[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  if (isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (isError) {
    return (
      <ErrorState description="La répartition par format n’a pas pu être chargée.">
        <Button variant="outline" onClick={onRetry}>
          Réessayer
        </Button>
      </ErrorState>
    );
  }
  if (rows.length === 0) {
    return (
      <EmptyState
        title="Aucune vente sur la période"
        description="Les parts par format apparaîtront dès la première vente."
      />
    );
  }

  const total = rows.reduce((sum, row) => sum + row.unitsSold, 0);

  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.formatType}>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-secondary text-sm font-medium">
              {FORMAT_LABELS[row.formatType as keyof typeof FORMAT_LABELS] ??
                row.formatType}
            </span>
            <span className="text-secondary tnum shrink-0 text-sm font-semibold">
              {share(row.unitsSold, total)} %
            </span>
          </div>
          <div className="bg-paper-100 mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
            <div
              className="bg-accent-strong h-full rounded-full"
              style={{ width: `${share(row.unitsSold, total)}%` }}
            />
          </div>
          <p className="type-secondary mt-1">
            {row.unitsSold} {row.unitsSold > 1 ? "exemplaires" : "exemplaire"} ·{" "}
            {formatPrice(row.grossTotal)}
          </p>
        </li>
      ))}
    </ul>
  );
}

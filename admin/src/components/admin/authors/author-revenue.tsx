"use client";

import { useState } from "react";
import { Download } from "lucide-react";

import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import {
  AdminPanel,
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import {
  DateRangePicker,
  rangeForPreset,
  type DateRange,
} from "@/src/components/admin/shell/date-range-picker";
import { RevenueChart } from "@/src/components/admin/shell/revenue-chart";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { IdCell } from "@/src/components/admin/shell/id-cell";
import { DataRow, DataRowFull, DataTable } from "@gebook/shared/ui/data-table";
import { ErrorState, Skeleton, TableSkeleton } from "@gebook/shared/ui/states";
import type { AuthorSale } from "@gebook/shared/domain/api-types";
import { PAYOUT_STATUS_LABELS } from "@gebook/shared/domain/payout-status";
import { formatDate, formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";
import {
  useAuthorRevenue,
  useAuthorRevenueTimeseries,
  useAuthorSales,
} from "./use-author-revenue";

const PER_PAGE = 20;

/**
 * « Ventes et revenus » de l'espace auteur.
 *
 * Chaque montant est l'instantané figé au moment de la vente, jamais un
 * recalcul à l'affichage : un auteur doit retrouver la même somme d'un mois
 * sur l'autre, même si le taux de commission a changé entre-temps (règle
 * n° 13).
 *
 * Les quatre totaux ne suivent pas la période : `/authors/me/revenue` donne
 * les totaux de toujours, et c'est ce que les libellés annoncent. Inventer un
 * filtre que l'API n'a pas aurait donné des chiffres faux sous un intitulé
 * juste.
 */
export function AuthorRevenuePanel() {
  const [range, setRange] = useState<DateRange>(() => rangeForPreset("year"));
  const [page, setPage] = useState(1);

  const revenue = useAuthorRevenue();
  const timeseries = useAuthorRevenueTimeseries(range);
  const sales = useAuthorSales(page, PER_PAGE);

  if (revenue.isError) {
    return (
      <ErrorState
        title="Aucune fiche d’auteur n’est rattachée à votre compte"
        description="Vos ventes apparaîtront ici dès qu’un éditeur aura associé votre compte à une fiche d’auteur."
      />
    );
  }

  const rows = sales.data?.data ?? [];

  return (
    <div className="space-y-6">
      <AdminStatGrid columns={4}>
        <AdminStatCard
          label="Ventes brutes"
          value={revenue.data ? formatPrice(revenue.data.grossTotal) : "—"}
          hint={
            revenue.data
              ? `${revenue.data.salesCount} vente${revenue.data.salesCount > 1 ? "s" : ""} depuis toujours`
              : undefined
          }
        />
        <AdminStatCard
          label="Commissions GeBook"
          value={revenue.data ? formatPrice(revenue.data.commissionTotal) : "—"}
          hint="prélevées sur le prix de vente"
        />
        <AdminStatCard
          label="Revenus nets"
          value={revenue.data ? formatPrice(revenue.data.netTotal) : "—"}
          hint="ce qui vous revient"
        />
        <AdminStatCard
          label="Solde disponible"
          value={revenue.data ? formatPrice(revenue.data.availableBalance) : "—"}
          hint="Aucun reversement automatique n’existe encore — ce solde n’a pas été versé."
        />
      </AdminStatGrid>

      <AdminPanel
        title="Vos revenus nets"
        description="Jour par jour, sur la période choisie."
        actions={
          <DateRangePicker value={range} onChange={setRange} initialPreset="year" />
        }
      >
        {timeseries.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : timeseries.isError ? (
          <ErrorState description="Le graphe de vos revenus n’a pas pu être chargé.">
            <Button variant="outline" onClick={() => void timeseries.refetch()}>
              Réessayer
            </Button>
          </ErrorState>
        ) : (
          <RevenueChart data={timeseries.data ?? []} label="Votre part" />
        )}
      </AdminPanel>

      <AdminTablePanel
        title="Historique des ventes"
        description="De la plus récente à la plus ancienne."
        actions={
          <Button
            variant="outline"
            size="sm"
            disabled={rows.length === 0}
            onClick={() => downloadCsv(rows, page)}
          >
            <Download aria-hidden className="size-4" />
            Exporter en CSV
          </Button>
        }
      >
        {sales.isLoading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : sales.isError ? (
          <ErrorState
            className="m-5"
            description="Vos ventes n’ont pas pu être chargées."
          >
            <Button variant="outline" onClick={() => void sales.refetch()}>
              Réessayer
            </Button>
          </ErrorState>
        ) : (
          <>
            <DataTable
              caption="Historique de vos ventes"
              className="rounded-none border-0"
              head={
                <>
                  <th scope="col">#</th>
                  <th scope="col">Date</th>
                  <th scope="col">Œuvre</th>
                  <th scope="col">Format</th>
                  <th scope="col" className="text-right!">
                    Prix de vente
                  </th>
                  <th scope="col" className="text-right!">
                    Commission
                  </th>
                  <th scope="col" className="text-right!">
                    Votre part
                  </th>
                  <th scope="col">Reversement</th>
                </>
              }
            >
              {rows.length === 0 ? (
                <DataRowFull colSpan={8}>Aucune vente pour le moment.</DataRowFull>
              ) : (
                rows.map((sale) => (
                  <DataRow key={sale.id}>
                    <td>
                      <IdCell id={sale.id} />
                    </td>
                    <td className="text-muted-foreground tnum whitespace-nowrap">
                      {formatDate(sale.soldAt)}
                    </td>
                    <td>
                      <span className="text-secondary block font-medium">
                        {sale.workTitle}
                      </span>
                      <span className="type-caption tnum">{sale.orderNumber}</span>
                    </td>
                    <td className="text-muted-foreground">
                      {formatTypeLabel(sale.formatType)}
                    </td>
                    <td className="tnum text-right">{formatPrice(sale.grossAmount)}</td>
                    <td className="text-muted-foreground tnum text-right">
                      {formatPrice(sale.gebookCommissionAmount)}
                    </td>
                    <td className="text-secondary tnum text-right font-semibold">
                      {formatPrice(sale.authorNetAmount)}
                    </td>
                    <td>
                      <Badge variant="neutral">
                        {PAYOUT_STATUS_LABELS[sale.payoutStatus] ?? sale.payoutStatus}
                      </Badge>
                    </td>
                  </DataRow>
                ))
              )}
            </DataTable>

            {sales.data && (
              <AdminPagination
                page={sales.data.meta.page}
                totalPages={sales.data.meta.totalPages}
                perPage={sales.data.meta.perPage}
                total={sales.data.meta.total}
                noun="Vente"
                feminine
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </AdminTablePanel>
    </div>
  );
}

/** Échappe une valeur pour un CSV : guillemets doublés, champ entre guillemets. */
function csvField(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

/**
 * Export CSV de la page affichée.
 *
 * De la page, et non de tout l'historique : l'API pagine, et redemander
 * silencieusement quatre cents ventes pour fabriquer un fichier qui ne
 * correspondrait plus à l'écran serait un autre export que celui demandé. Le
 * numéro de page est dans le nom du fichier pour que ce soit dit.
 */
function downloadCsv(rows: AuthorSale[], page: number): void {
  const header = [
    "Date",
    "Œuvre",
    "Commande",
    "Format",
    "Prix de vente",
    "Commission",
    "Votre part",
    "Reversement",
  ];
  const lines = rows.map((sale) =>
    [
      sale.soldAt.slice(0, 10),
      sale.workTitle,
      sale.orderNumber,
      formatTypeLabel(sale.formatType),
      sale.grossAmount,
      sale.gebookCommissionAmount,
      sale.authorNetAmount,
      PAYOUT_STATUS_LABELS[sale.payoutStatus] ?? sale.payoutStatus,
    ]
      .map(csvField)
      .join(";"),
  );

  const content = `\uFEFF${header.map(csvField).join(";")}\n${lines.join("\n")}\n`;
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `gebook-mes-ventes-page-${page}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

"use client";

import { useState } from "react";
import { Download } from "lucide-react";

import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import {
  DateRangePicker,
  rangeForPreset,
  type DateRange,
} from "@/src/components/admin/shell/date-range-picker";
import { Button } from "@gebook/shared/ui/button";
import { IdCell } from "@gebook/shared/ui/id-cell";
import { DataRow, DataRowFull, DataTable } from "@gebook/shared/ui/data-table";
import { ErrorState, TableSkeleton } from "@gebook/shared/ui/states";
import { formatPrice } from "@gebook/shared/utils/format";
import type { TenantStatistics, TenantWorkSales } from "@gebook/shared/domain/api-types";
import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import { useStatisticsDashboard } from "./use-statistics-dashboard";
import { useTenantWorkSales, useTenantWorkSalesExport } from "./use-tenant-sales";

/**
 * « Finances » de l'espace éditeur.
 *
 * Les trois totaux sont recomposés depuis la répartition par œuvre, et non
 * demandés à une seconde route : un écran qui additionne ses propres lignes
 * ne peut pas afficher un total qui contredit son tableau.
 *
 * La colonne « Frais » n'est pas dans le document validé, mais sans elle la
 * ligne ne se referme pas : le prestataire de paiement prélève sa part avant
 * la commission GeBook. Mieux vaut une colonne de plus qu'une soustraction
 * fausse.
 */
export function TenantFinances() {
  const [range, setRange] = useState<DateRange>(() => rangeForPreset("year"));
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useTenantWorkSales(range, { page });
  const exportQuery = useTenantWorkSalesExport(range);

  /*
   * Les trois chiffres de synthèse viennent de `/tenant/statistics`, qui agrège
   * la période entière en base — et non de la somme des lignes affichées, qui
   * depuis la pagination ne couvre qu'une page. Un total calculé sur vingt
   * lignes et présenté comme celui de l'année serait faux.
   */
  const { summaryQuery } = useStatisticsDashboard<TenantStatistics>({
    range,
    basePath: "/tenant/statistics",
    queryKeyRoot: ["admin", "tenant-statistics"],
  });
  const statistics = summaryQuery.data;

  const rows = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-end gap-3">
        <DateRangePicker value={range} onChange={setRange} initialPreset="year" />
      </div>

      <AdminStatGrid columns={3}>
        <AdminStatCard
          label="Ventes brutes"
          value={
            summaryQuery.isLoading || statistics === undefined
              ? "—"
              : formatPrice(statistics.revenueCollected)
          }
          hint={
            data === undefined
              ? undefined
              : `${data.meta.total} œuvre${data.meta.total > 1 ? "s" : ""} vendue${
                  data.meta.total > 1 ? "s" : ""
                } sur la période`
          }
        />
        <AdminStatCard
          label="Commissions GeBook"
          value={
            summaryQuery.isLoading || statistics === undefined
              ? "—"
              : formatPrice(statistics.commissionTotal)
          }
          hint="prélevées sur les ventes de la période"
        />
        <AdminStatCard
          label="Revenus nets"
          value={
            summaryQuery.isLoading || statistics === undefined
              ? "—"
              : formatPrice(statistics.authorNetTotal)
          }
          hint="part revenant aux auteurs de l’espace"
        />
      </AdminStatGrid>

      <AdminTablePanel
        title="Par œuvre"
        description="Ventes brutes, frais, commission et net, œuvre par œuvre."
        actions={
          <Button
            variant="outline"
            size="sm"
            disabled={rows.length === 0}
            isLoading={exportQuery.isFetching}
            onClick={() => {
              // Toutes les pages, pas seulement celle affichée.
              void exportQuery.refetch().then((result) => {
                if (result.data) downloadCsv(result.data, range);
              });
            }}
          >
            <Download aria-hidden className="size-4" />
            Exporter en CSV
          </Button>
        }
      >
        {isLoading ? (
          <TableSkeleton rows={5} />
        ) : isError ? (
          <ErrorState
            className="m-5"
            description="Les ventes de l’espace n’ont pas pu être chargées."
          >
            <Button variant="outline" onClick={() => void refetch()}>
              Réessayer
            </Button>
          </ErrorState>
        ) : (
          <DataTable
            caption="Ventes par œuvre"
            className="rounded-none border-0"
            head={
              <>
                <th scope="col">#</th>
                <th scope="col">Œuvre</th>
                <th scope="col" className="text-right!">
                  Exemplaires
                </th>
                <th scope="col" className="text-right!">
                  Ventes brutes
                </th>
                <th scope="col" className="text-right!">
                  Frais
                </th>
                <th scope="col" className="text-right!">
                  Commission
                </th>
                <th scope="col" className="text-right!">
                  Net
                </th>
              </>
            }
          >
            {rows.length === 0 ? (
              <DataRowFull colSpan={7}>Aucune vente sur la période choisie.</DataRowFull>
            ) : (
              rows.map((row) => (
                <DataRow key={row.workId}>
                  <td>
                    <IdCell id={row.workId} />
                  </td>
                  <td>
                    <span className="text-secondary block font-medium">
                      {row.workTitle}
                    </span>
                    <span className="type-secondary">{row.authorName}</span>
                  </td>
                  <td className="tnum text-right">{row.unitsSold}</td>
                  <td className="tnum text-right">{formatPrice(row.grossTotal)}</td>
                  <td className="text-muted-foreground tnum text-right">
                    {formatPrice(row.providerFeeTotal)}
                  </td>
                  <td className="text-muted-foreground tnum text-right">
                    {formatPrice(row.commissionTotal)}
                  </td>
                  <td className="text-secondary tnum text-right font-semibold">
                    {formatPrice(row.netTotal)}
                  </td>
                </DataRow>
              ))
            )}
          </DataTable>
        )}

        {data && (
          <AdminPagination
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            perPage={data.meta.perPage}
            total={data.meta.total}
            noun="Œuvre"
            feminine
            onPageChange={setPage}
          />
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
 * Export CSV des lignes déjà affichées.
 *
 * Construit dans le navigateur à partir des données chargées : rien n'est
 * redemandé, donc le fichier contient exactement ce que l'écran montre — pas
 * une autre période, pas d'autres arrondis. Séparateur point-virgule et BOM :
 * c'est ce qu'attend un Excel en français, qui sinon colle toute la ligne
 * dans une seule cellule et abîme les accents.
 */
function downloadCsv(rows: TenantWorkSales[], range: DateRange): void {
  const header = [
    "Œuvre",
    "Auteur",
    "Exemplaires",
    "Ventes brutes",
    "Frais prestataire",
    "Commission GeBook",
    "Net",
  ];
  const lines = rows.map((row) =>
    [
      row.workTitle,
      row.authorName,
      row.unitsSold,
      row.grossTotal,
      row.providerFeeTotal,
      row.commissionTotal,
      row.netTotal,
    ]
      .map(csvField)
      .join(";"),
  );

  const content = `\uFEFF${header.map(csvField).join(";")}\n${lines.join("\n")}\n`;
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `gebook-ventes-${range.from.slice(0, 10)}-${range.to.slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

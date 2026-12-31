"use client";

import { useState } from "react";
import Link from "next/link";
import { BookText, Coins, Percent, ShoppingBag } from "lucide-react";

import {
  AdminPageHeader,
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
import { formatPrice } from "@gebook/shared/utils/format";
import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/src/lib/api/admin-api";
import type { WorkStats } from "@/src/components/admin/works/work-create.schema";
import {
  useAuthorRevenue,
  useAuthorUnitsTimeseries,
  useAuthorWorkSales,
} from "./use-author-revenue";

/**
 * Vue d'ensemble de l'espace auteur — l'écran « Bonjour Mireille » du
 * document validé.
 *
 * Les chiffres d'œuvres viennent de `/admin/works/stats`, que RLS restreint
 * déjà aux œuvres de cet auteur ; les ventes de `/authors/me/*`, où l'API
 * retrouve la fiche par `authors.user_id`. Un membre sans fiche d'auteur n'a
 * pas de ventes à voir, et la page le dit plutôt que d'afficher des zéros.
 */
export function AuthorDashboard({ firstName }: { firstName: string }) {
  const [range, setRange] = useState<DateRange>(() => rangeForPreset("year"));

  const { data: workStats } = useQuery({
    queryKey: ["admin", "works", "stats"],
    queryFn: () => adminFetch<WorkStats>("/works/stats"),
  });

  const revenue = useAuthorRevenue();
  const units = useAuthorUnitsTimeseries(range);
  // Cinq lignes : « Vos meilleures ventes » est un aperçu, pas un tableau.
  const works = useAuthorWorkSales(range, { perPage: 5 });

  /*
   * Les exemplaires vendus se somment sur la série temporelle, pas sur les
   * cinq lignes affichées : une page d'aperçu ne porte pas le total de la
   * période.
   */
  const unitsSold = (units.data ?? []).reduce((sum, point) => sum + point.unitsSold, 0);
  const noAuthorProfile = revenue.isError;

  return (
    <>
      <AdminPageHeader
        title={`Bonjour ${firstName}`}
        description="Vos œuvres, vos ventes et ce qu’elles vous rapportent."
        actions={
          <Button asChild>
            <Link href="/oeuvres">Mes œuvres</Link>
          </Button>
        }
      />

      {noAuthorProfile ? (
        /*
         * 403 sur `/authors/me/revenue` : le compte est bien membre de
         * l'espace, mais aucune fiche d'auteur ne lui est rattachée (règle
         * n° 4). Ce n'est pas une panne, et afficher « 0 FCFA » laisserait
         * croire à des ventes nulles plutôt qu'à l'absence de fiche.
         */
        <EmptyState
          icon={BookText}
          title="Aucune fiche d’auteur n’est rattachée à votre compte"
          description="Vos ventes apparaîtront ici dès qu’un éditeur aura associé votre compte à une fiche d’auteur."
        >
          <Button asChild variant="outline">
            <Link href="/oeuvres">Voir les œuvres</Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-end justify-end gap-3">
            <DateRangePicker value={range} onChange={setRange} initialPreset="year" />
          </div>

          <AdminStatGrid columns={4}>
            <AdminStatCard
              label="Œuvres"
              value={workStats?.total ?? "—"}
              hint={
                workStats
                  ? `${workStats.published} publiée${workStats.published > 1 ? "s" : ""}`
                  : undefined
              }
              icon={BookText}
            />
            <AdminStatCard
              label="Exemplaires vendus"
              value={works.isLoading ? "—" : unitsSold}
              hint="sur la période choisie"
              icon={ShoppingBag}
            />
            <AdminStatCard
              label="Revenus nets"
              value={revenue.data ? formatPrice(revenue.data.netTotal) : "—"}
              hint="après commission, depuis toujours"
              icon={Coins}
            />
            <AdminStatCard
              label="Commissions"
              value={revenue.data ? formatPrice(revenue.data.commissionTotal) : "—"}
              hint="prélevées par GeBook"
              icon={Percent}
            />
          </AdminStatGrid>

          <AdminPanel
            title="Exemplaires vendus"
            description="Jour par jour, sur la période choisie."
            className="mt-6"
          >
            {units.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : units.isError ? (
              <ErrorState description="Le graphe de vos ventes n’a pas pu être chargé.">
                <Button variant="outline" onClick={() => void units.refetch()}>
                  Réessayer
                </Button>
              </ErrorState>
            ) : (
              <SalesChart data={units.data ?? []} />
            )}
          </AdminPanel>

          <AdminPanel
            title="Ventes par œuvre"
            description="De la plus vendue à la moins vendue."
            className="mt-6"
            actions={
              <Button asChild variant="outline" size="sm">
                <Link href="/ventes">Ventes et revenus</Link>
              </Button>
            }
          >
            {works.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (works.data?.data ?? []).length === 0 ? (
              <EmptyState
                title="Aucune vente sur la période"
                description="Élargissez la période, ou publiez une nouvelle œuvre."
              />
            ) : (
              <ul className="space-y-3">
                {(works.data?.data ?? []).map((row) => (
                  <li key={row.workId}>
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-secondary truncate text-sm font-medium">
                        {row.workTitle}
                      </span>
                      <span className="text-secondary tnum shrink-0 text-sm font-semibold">
                        {row.unitsSold} {row.unitsSold > 1 ? "exemplaires" : "exemplaire"}
                      </span>
                    </div>
                    <div className="bg-paper-100 mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
                      <div
                        className="bg-secondary h-full rounded-full"
                        style={{
                          width: `${unitsSold > 0 ? Math.min(100, Math.round((row.unitsSold / unitsSold) * 100)) : 0}%`,
                        }}
                      />
                    </div>
                    <p className="type-secondary mt-1">
                      {formatPrice(row.netTotal)} pour vous
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </AdminPanel>
        </>
      )}
    </>
  );
}

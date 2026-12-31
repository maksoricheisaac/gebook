"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import Link from "next/link";
import { BookText, Coins, ShoppingBag, UserSquare2 } from "lucide-react";

import {
  AdminPageHeader,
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
import { ErrorState } from "@gebook/shared/ui/states";
import { adminFetch } from "@/src/lib/api/admin-api";
import type {
  AdminTenantProfile,
  TenantStatistics,
} from "@gebook/shared/domain/api-types";
import type {
  WorkListItem,
  WorkStats,
} from "@/src/components/admin/works/work-create.schema";
import type { AuthorOption, Paginated } from "@gebook/shared/domain/api-types";
import { WORK_STATUS_LABELS, workStatusTone } from "@gebook/shared/domain/work-status";
import { formatPrice } from "@gebook/shared/utils/format";
import { useStatisticsDashboard } from "./use-statistics-dashboard";
import { useTenantWorkSales } from "./use-tenant-sales";

type TenantProfile = Pick<AdminTenantProfile, "name">;

/**
 * « Vue d'ensemble » de l'espace éditeur — l'écran « Éditions Rive Haute » du
 * document validé.
 *
 * Distinct du tableau de bord plateforme : les chiffres viennent de
 * `/admin/tenant/statistics`, scopés au tenant actif par RLS — un membre
 * owner/admin/finance y voit exactement ses propres ventes, jamais celles
 * d'un autre espace. Rendu côté client (comme les autres pages admin) parce
 * que le tenant actif dépend d'un cookie que seul un composant client relit
 * de façon cohérente avec le reste du back-office.
 */
export function TenantDashboard() {
  const [range, setRange] = useState<DateRange>(() => rangeForPreset("30d"));
  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: profile } = useQuery({
    queryKey: ["admin", "tenant-settings"],
    queryFn: () => adminFetch<TenantProfile>("/tenant"),
  });

  /*
   * « 6 publiées, 1 en relecture » : la répartition vient de
   * `/admin/works/stats`, qui compte sur tout le catalogue de l'espace. Elle
   * ne dépend donc pas de la période choisie plus bas, et ne doit pas être
   * recalculée avec elle — un catalogue n'est pas une vente.
   */
  const { data: workStats } = useQuery({
    queryKey: ["admin", "works", "stats"],
    queryFn: () => adminFetch<WorkStats>("/works/stats"),
  });

  // « Le catalogue » du document : les cinq dernières œuvres, pas le tableau
  // entier — celui-ci a sa page, et l'aperçu doit y mener plutôt que la
  // recopier.
  const { data: works } = useQuery({
    queryKey: ["admin", "works", "overview"],
    queryFn: () => adminFetch<Paginated<WorkListItem>>("/works?perPage=5"),
  });

  const { data: authors } = useQuery({
    queryKey: ["admin", "authors", "options"],
    queryFn: () => adminFetch<Paginated<AuthorOption>>("/authors?perPage=100"),
  });

  const authorName = (authorId: string): string =>
    authors?.data.find((author) => author.id === authorId)?.penName ?? "—";

  // Moment d'accueil après « Créer mon espace » (Phase 2, onboarding) :
  // `createTenantAction` redirige ici avec `?workspace_created=1`. Le nom de
  // l'espace apparaît déjà juste en dessous dans l'en-tête — le message reste
  // donc générique et n'attend pas `profile` pour s'afficher. Le paramètre
  // est retiré de l'URL après lecture pour qu'un rafraîchissement de la page
  // ne redéclenche pas le message.
  useEffect(() => {
    if (searchParams.get("workspace_created") !== "1") {
      return;
    }
    toast.success("Votre espace est prêt.", {
      description: "Ajoutez vos auteurs et publiez vos premières œuvres dès maintenant.",
    });
    router.replace("/");
    // `router` est stable d'un rendu à l'autre dans l'App Router : le déclarer
    // satisfait la règle sans rien changer au comportement, et c'est préférable
    // à une suppression — une dépendance omise se remarque, une règle éteinte
    // non.
  }, [searchParams, router]);

  const { summaryQuery, timeseriesQuery } = useStatisticsDashboard<TenantStatistics>({
    range,
    basePath: "/tenant/statistics",
    queryKeyRoot: ["admin", "tenant-statistics"],
  });

  const { data: statistics, isLoading, isError, refetch } = summaryQuery;

  // Cinq lignes : le document en montre quatre ou cinq, et au-delà ce n’est
  // plus un aperçu mais le tableau de l’écran « Performances ».
  const topSales = useTenantWorkSales(range, { perPage: 5 });

  const {
    data: timeseries,
    isLoading: isTimeseriesLoading,
    isError: isTimeseriesError,
    refetch: refetchTimeseries,
  } = timeseriesQuery;

  return (
    <>
      {/*
       * Le document met le nom de la maison en titre, pas le prénom de la
       * personne : on arrive ici pour voir où en est le catalogue, et il y a
       * autant de membres que de rôles dans un espace.
       */}
      <AdminPageHeader
        title={profile?.name ?? "Votre espace"}
        description="Vue d’ensemble du catalogue et de ses ventes."
        actions={
          <Button asChild>
            <Link href="/works">Gérer le catalogue</Link>
          </Button>
        }
      />

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="type-panel text-secondary mb-1">Ventes de l’espace</h2>
          <p className="text-muted-foreground text-sm">Sur la période choisie.</p>
        </div>
        <DateRangePicker value={range} onChange={setRange} />
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="bg-paper-200 h-28 animate-pulse rounded-card" />
          ))}
        </div>
      ) : isError || !statistics ? (
        <ErrorState description="Les chiffres de cet espace n’ont pas pu être chargés.">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
          >
            Réessayer
          </Button>
        </ErrorState>
      ) : (
        <>
          {/*
           * `columns={3}` plutôt que la grille par défaut à 4 colonnes :
           * avec 6 cartes, 4 colonnes auraient laissé une deuxième ligne de
           * seulement 2 cartes, entourées de deux emplacements vides. 3
           * colonnes remplissent exactement deux lignes pleines.
           */}
          {/*
           * Les quatre chiffres du document : Œuvres au catalogue, Auteurs
           * associés, Exemplaires vendus, Ventes brutes.
           *
           * « Exemplaires vendus » compte les lignes vendues (`salesCount`,
           * une `SaleDistribution` par ligne de commande) et non les
           * commandes : c'est bien le nombre d'exemplaires partis.
           */}
          <AdminStatGrid columns={4}>
            <AdminStatCard
              label="Œuvres au catalogue"
              value={workStats?.total ?? statistics.publishedWorks}
              hint={
                workStats
                  ? `${workStats.published} publiée${workStats.published > 1 ? "s" : ""}, ${workStats.submitted} en relecture`
                  : undefined
              }
              icon={BookText}
            />
            <AdminStatCard
              label="Auteurs associés"
              value={statistics.activeAuthors}
              hint="à au moins une œuvre vendue sur la période"
              icon={UserSquare2}
            />
            <AdminStatCard
              label="Exemplaires vendus"
              value={statistics.salesCount}
              hint={`${statistics.ordersCount} commande${statistics.ordersCount > 1 ? "s" : ""}, ${statistics.readersCount} lecteur${statistics.readersCount > 1 ? "s" : ""}`}
              icon={ShoppingBag}
            />
            <AdminStatCard
              label="Ventes brutes"
              value={formatPrice(statistics.revenueCollected)}
              hint="sur la période choisie"
              icon={Coins}
            />
          </AdminStatGrid>

          <section className="mt-6">
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <AdminStatCard
                label="Commissions GeBook"
                value={formatPrice(statistics.commissionTotal)}
                hint="prélevées sur les ventes de la période"
              />
              <AdminStatCard
                label="Dû aux auteurs"
                value={formatPrice(statistics.authorNetTotal)}
              />
              <AdminStatCard
                label="Solde disponible"
                value={formatPrice(statistics.availableBalance)}
                hint="Aucun reversement automatique n’existe encore — ce solde n’a pas été versé."
              />
            </dl>
          </section>

          <section className="mt-10">
            <h2 className="type-panel text-secondary mb-1">Encaissement</h2>
            <p className="text-muted-foreground mb-4 text-sm">
              Somme des ventes de cet espace, jour par jour, sur la période choisie.
            </p>
            <div className="border-border bg-card rounded-card border p-5">
              {isTimeseriesLoading ? (
                <div className="bg-paper-200 h-64 w-full animate-pulse rounded-card" />
              ) : isTimeseriesError || !timeseries ? (
                <ErrorState
                  description="Le graphe n’a pas pu être chargé."
                  className="border-0 bg-transparent py-8"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void refetchTimeseries()}
                  >
                    Réessayer
                  </Button>
                </ErrorState>
              ) : timeseries.every((point) => Number(point.revenueCollected) === 0) ? (
                <p className="text-muted-foreground py-8 text-center text-sm">
                  Aucun encaissement sur cette période.
                </p>
              ) : (
                <RevenueChart data={timeseries} />
              )}
            </div>
          </section>

          {/*
           * « Les plus vendus » du document : le classement vient de
           * `/admin/tenant/statistics/works` (tâche B12b), donc de toutes les
           * ventes de la période — pas de la seule page affichée, qui n'aurait
           * pas été un classement.
           */}
          <section className="mt-10">
            <AdminTablePanel
              title="Les plus vendus"
              description="Sur la période choisie."
              actions={
                <Button asChild variant="outline" size="sm">
                  <Link href="/performance">Voir les performances</Link>
                </Button>
              }
            >
              {topSales.isLoading ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={index}
                      className="bg-paper-200 h-10 animate-pulse rounded-field"
                    />
                  ))}
                </div>
              ) : (topSales.data?.data ?? []).length === 0 ? (
                <p className="text-muted-foreground px-5 py-10 text-center text-sm">
                  Aucune vente sur cette période.
                </p>
              ) : (
                <ol className="divide-border divide-y">
                  {(topSales.data?.data ?? []).map((row, index) => (
                    <li key={row.workId} className="flex items-center gap-4 px-5 py-3">
                      <span
                        aria-hidden
                        className="text-muted-foreground tnum w-4 shrink-0 text-sm"
                      >
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="text-secondary block truncate text-sm font-semibold">
                          {row.workTitle}
                        </span>
                        <span className="type-secondary block truncate">
                          {row.authorName}
                        </span>
                      </span>
                      <span className="text-secondary tnum shrink-0 text-sm font-semibold">
                        {row.unitsSold}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </AdminTablePanel>
          </section>

          {/* « Le catalogue » du document, avec son bouton « Gérer le catalogue ». */}
          <section className="mt-10">
            <AdminTablePanel
              title="Le catalogue"
              description="Les cinq dernières œuvres de l’espace."
              actions={
                <Button asChild variant="outline" size="sm">
                  <Link href="/works">Gérer le catalogue</Link>
                </Button>
              }
            >
              {!works ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={index}
                      className="bg-paper-200 h-10 animate-pulse rounded-field"
                    />
                  ))}
                </div>
              ) : works.data.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <p className="text-muted-foreground text-sm">
                    Aucune œuvre dans cet espace pour le moment.
                  </p>
                  <Button asChild size="sm" className="mt-4">
                    <Link href="/works">Ajouter une œuvre</Link>
                  </Button>
                </div>
              ) : (
                <ul className="divide-border divide-y">
                  {works.data.map((work) => (
                    <li key={work.id}>
                      <Link
                        href={`/works/${work.id}`}
                        className="hover:bg-muted/60 flex items-center justify-between gap-4 px-5 py-3 transition-colors duration-[var(--duration-fast)]"
                      >
                        <span className="min-w-0">
                          <span className="text-secondary block truncate text-sm font-semibold">
                            {work.title}
                          </span>
                          <span className="type-secondary block truncate">
                            {authorName(work.authorId)}
                          </span>
                        </span>
                        <Badge variant={workStatusTone(work.status)} className="shrink-0">
                          {WORK_STATUS_LABELS[work.status]}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AdminTablePanel>
          </section>
        </>
      )}
    </>
  );
}

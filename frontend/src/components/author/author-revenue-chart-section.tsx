"use client";

import { useEffect, useState } from "react";

import {
  DateRangePicker,
  rangeForPreset,
  type DateRange,
} from "@/src/components/admin/shell/date-range-picker";
import { RevenueChart } from "@/src/components/admin/shell/revenue-chart";
import { Button } from "@/src/components/ui/button";
import { ErrorState } from "@/src/components/ui/states";
import { authorFetch } from "@/src/lib/api/author-api";
import type { RevenueTimeseriesPoint } from "@/src/lib/shared/api-types";

function buildQuery(range: DateRange): string {
  return `?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
}

/**
 * Un seul état pour une seule requête. Trois booléens indépendants
 * (`isLoading`, `isError`, données à `null`) laissaient exprimer des
 * combinaisons qui n'arrivent jamais — en erreur *et* en chargement, prêt sans
 * données — et le rendu devait les écarter à la main (`isError || !timeseries`).
 */
type ChartState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; points: RevenueTimeseriesPoint[] };

/**
 * Courbe de ce qui revient à l'auteur, jour par jour (parité avec le graphe
 * déjà présent sur les tableaux de bord plateforme/espace).
 *
 * Pas de React Query ici : `QueryProvider` est délibérément réservé au
 * back-office (les pages publiques sont rendues côté serveur, voir
 * `query-provider.tsx`) — cette page vit dans `(site)`, pas `(admin)`. L'état
 * de la période et son rechargement restent donc un simple
 * `useState`/`useEffect`, exactement ce que `DateRangePicker` attend de son
 * appelant.
 */
export function AuthorRevenueChartSection() {
  const [range, setRange] = useState<DateRange>(() => rangeForPreset("30d"));
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<ChartState>({ status: "loading" });

  // Le retour à l'état « chargement » est posé depuis l'événement qui le
  // provoque, pas depuis l'effet : changer de période ou réessayer sont des
  // actions de l'utilisateur, pas une synchronisation avec un système externe.
  // Le premier chargement n'a rien à poser — c'est l'état initial.
  function handleRangeChange(next: DateRange): void {
    setState({ status: "loading" });
    setRange(next);
  }

  function handleRetry(): void {
    setState({ status: "loading" });
    // `range` n'a pas changé : il faut un jeton pour que l'effet rejoue.
    setReloadToken((token) => token + 1);
  }

  useEffect(() => {
    let cancelled = false;

    authorFetch<RevenueTimeseriesPoint[]>(`/me/sales/timeseries${buildQuery(range)}`)
      .then((points) => {
        if (!cancelled) setState({ status: "ready", points });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });

    return () => {
      cancelled = true;
    };
  }, [range, reloadToken]);

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="type-h3 text-secondary mb-1">Ce qui vous revient</h2>
          <p className="text-muted-foreground text-sm">
            Somme de vos ventes, jour par jour, sur la période choisie.
          </p>
        </div>
        <DateRangePicker value={range} onChange={handleRangeChange} />
      </div>

      <div className="border-border bg-card rounded-lg border p-5">
        {state.status === "loading" ? (
          <div className="bg-paper-200 h-64 w-full animate-pulse rounded-md" />
        ) : state.status === "error" ? (
          <ErrorState
            description="Le graphe n’a pas pu être chargé."
            className="border-0 bg-transparent py-8"
          >
            <Button type="button" variant="outline" size="sm" onClick={handleRetry}>
              Réessayer
            </Button>
          </ErrorState>
        ) : state.points.every((point) => Number(point.revenueCollected) === 0) ? (
          <p className="text-muted-foreground py-8 text-center text-sm">
            Aucun montant sur cette période.
          </p>
        ) : (
          <RevenueChart data={state.points} label="Vous revient" />
        )}
      </div>
    </section>
  );
}

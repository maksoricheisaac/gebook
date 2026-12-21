import type { DateRange } from "@/src/components/admin/shell/date-range-picker";

/**
 * Chiffres de catalogue : des états actuels (combien d'œuvres sont publiées
 * *maintenant*), pas des événements datés — ils ne bougent donc pas avec la
 * période sélectionnée, contrairement aux ventes. Résolus côté serveur
 * (`app/(admin)/admin/page.tsx`) via l'API publique du catalogue.
 */
export interface CatalogSnapshot {
  publishedWorks: number;
  featuredWorks: number;
  authorsCount: number;
  emptyCategories: number;
}

/**
 * Fragment de requête d'une période.
 *
 * Les bornes passent par `encodeURIComponent` : elles viennent d'un sélecteur
 * de dates, mais rien ne garantit qu'un futur préréglage n'y mettra pas un
 * caractère à échapper, et une borne mal encodée produirait une plage
 * silencieusement fausse plutôt qu'une erreur.
 */
export function buildStatisticsQuery(range: DateRange): string {
  return `?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
}

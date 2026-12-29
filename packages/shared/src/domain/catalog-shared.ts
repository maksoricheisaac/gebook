/** Constantes et helpers isomorphes du catalogue (importables côté client). */

import { FORMAT_LABELS } from "../utils/format";

/**
 * Formats proposables, et leur nom à l'écran.
 *
 * Les valeurs (`pdf`, `paper`) sont celles de l'API et de la base : elles ne
 * bougent pas. Les libellés, eux, suivent le document validé, qui parle de
 * « Numérique » et de « Broché » plutôt que de « PDF » et de « Papier » —
 * c'est le vocabulaire d'une librairie, pas celui d'un gestionnaire de
 * fichiers. « Numérique » reste exact : la décision produit « PDF d'abord »
 * (2026-09) fait du PDF le seul format numérique proposé.
 */
export const FORMAT_OPTIONS = [
  { value: "pdf", label: FORMAT_LABELS.pdf },
  { value: "paper", label: FORMAT_LABELS.paper },
] as const;

export type FormatType = (typeof FORMAT_OPTIONS)[number]["value"];

export function isFormatType(value: string): value is FormatType {
  return FORMAT_OPTIONS.some((option) => option.value === value);
}

/**
 * Ordres de tri acceptés par `GET /works`.
 *
 * `newest` trie sur la seule date de publication ; `featured` fait remonter la
 * sélection éditoriale. Les deux existent côté API — ce ne sont pas des
 * libellés sans effet.
 */
export const SORT_OPTIONS = [
  { value: "newest", label: "Nouveautés" },
  { value: "featured", label: "Notre sélection" },
] as const;

export const WORKS_SORTS = SORT_OPTIONS.map((option) => option.value);

export type WorksSort = (typeof SORT_OPTIONS)[number]["value"];

export function isWorksSort(value: string): value is WorksSort {
  return SORT_OPTIONS.some((option) => option.value === value);
}

/** Initiales servant de vignette tant qu'aucune photo d'auteur n'est téléversée. */
export function authorInitials(penName: string): string {
  return penName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

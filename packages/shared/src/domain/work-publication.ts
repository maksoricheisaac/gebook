import type { WorkStatus } from "./work-status";

/**
 * Les quatre jalons du suivi de publication d'une œuvre.
 *
 * La maquette les montre comme une frise : brouillon créé, soumise à
 * relecture, relecture par GeBook, mise en vente. Ce ne sont pas les huit
 * statuts de `WorkStatus` — c'est la lecture qu'en fait un auteur, qui veut
 * savoir où en est son livre et ce qu'il attend.
 */
export type PublicationStageKey = "draft" | "submitted" | "review" | "onSale";

/**
 * `done` : le jalon est franchi. `current` : c'est là que l'œuvre se trouve.
 * `upcoming` : pas encore atteint. `rejected` : la relecture a conclu par un
 * refus — un état à part, parce qu'il ne se lit ni comme un succès ni comme
 * une attente.
 */
export type PublicationStageState = "done" | "current" | "upcoming" | "rejected";

export interface PublicationStage {
  key: PublicationStageKey;
  label: string;
  state: PublicationStageState;
  /**
   * Ce qui s'affiche sous le libellé quand aucune date n'est connue.
   *
   * Seules deux dates sont réellement stockées — `createdAt` et `publishedAt`.
   * La date de soumission ne l'est pas (tâche B17) : plutôt que d'en inventer
   * une, le jalon dit son état. La maquette fait d'ailleurs la même chose pour
   * les jalons à venir (« En cours », « Après validation »).
   */
  caption: string;
}

const LABELS: Record<PublicationStageKey, string> = {
  draft: "Brouillon créé",
  submitted: "Soumise à relecture",
  review: "Relecture par GeBook",
  onSale: "Mise en vente",
};

type StageSpec = [PublicationStageState, string];

/**
 * Pour chaque statut, l'état des quatre jalons.
 *
 * Écrit en toutes lettres plutôt que déduit d'un ordre : `rejected` et
 * `archived` ne sont pas « plus avancés » que `published`, et une table
 * explicite se relit sans avoir à simuler un parcours dans sa tête.
 */
const BY_STATUS: Record<WorkStatus, [StageSpec, StageSpec, StageSpec, StageSpec]> = {
  draft: [
    ["done", ""],
    ["upcoming", "Pas encore soumise"],
    ["upcoming", "Après soumission"],
    ["upcoming", "Après validation"],
  ],
  submitted: [
    ["done", ""],
    ["done", "Envoyée"],
    ["current", "En attente de prise en charge"],
    ["upcoming", "Après validation"],
  ],
  under_review: [
    ["done", ""],
    ["done", "Envoyée"],
    ["current", "En cours"],
    ["upcoming", "Après validation"],
  ],
  approved: [
    ["done", ""],
    ["done", "Envoyée"],
    ["done", "Approuvée"],
    ["current", "Prête à être mise en vente"],
  ],
  published: [
    ["done", ""],
    ["done", "Envoyée"],
    ["done", "Approuvée"],
    ["done", ""],
  ],
  rejected: [
    ["done", ""],
    ["done", "Envoyée"],
    ["rejected", "Refusée"],
    ["upcoming", "Après validation"],
  ],
  inactive: [
    ["done", ""],
    ["done", "Envoyée"],
    ["done", "Approuvée"],
    ["done", "Retirée de la vente"],
  ],
  archived: [
    ["done", ""],
    ["done", "Envoyée"],
    ["done", "Approuvée"],
    ["done", "Archivée"],
  ],
};

const KEYS: PublicationStageKey[] = ["draft", "submitted", "review", "onSale"];

export function publicationStages(status: WorkStatus): PublicationStage[] {
  const specs = BY_STATUS[status] ?? BY_STATUS.draft;

  return KEYS.map((key, index) => ({
    key,
    label: LABELS[key],
    state: specs[index][0],
    caption: specs[index][1],
  }));
}

/**
 * Une œuvre peut-elle être retirée de la relecture ?
 *
 * Le backend n'autorise un auteur qu'à repasser entre `draft` et `submitted`
 * (`assertAllowedStatus`, permission `author-self`). Une fois la relecture
 * commencée, le retrait ne lui appartient plus. Cette fonction ne fait
 * qu'éviter de proposer un bouton qui serait refusé : l'autorité reste au
 * backend, qui revalide la transition.
 */
export function canWithdrawFromReview(status: WorkStatus): boolean {
  return status === "submitted";
}

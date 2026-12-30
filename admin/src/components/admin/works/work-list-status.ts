import type { WorkStatus } from "@gebook/shared/domain/work-status";

/**
 * Onglets de la liste des œuvres accessibles par l'adresse.
 *
 * Seuls les quatre onglets du document validé sont adressables — « Toutes »,
 * « Publiées », « En relecture », « Brouillons ». Les états intermédiaires du
 * circuit éditorial (`under_review`, `approved`) n'ont pas d'onglet : les
 * rendre adressables donnerait un onglet sans compteur et sans titre.
 */
const STATUS_BY_SLUG: Record<string, WorkStatus> = {
  publiees: "published",
  "en-relecture": "submitted",
  brouillons: "draft",
};

/**
 * Traduit `?statut=` en statut d'œuvre. Une valeur inconnue, absente ou
 * répétée retombe sur « Toutes » plutôt que sur une liste vide inexplicable.
 */
export function workListStatus(value: string | string[] | undefined): WorkStatus | null {
  if (typeof value !== "string") return null;
  return STATUS_BY_SLUG[value] ?? null;
}

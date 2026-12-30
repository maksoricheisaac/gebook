import type { WorkStatus } from "@gebook/shared/domain/work-status";

/**
 * Les quatre points de contrôle du document validé, dans son ordre.
 *
 * Ils ne sont enregistrés nulle part : aucune table ne porte de relecture.
 * Ce ne sont donc pas des données, mais un garde-fou local — tant que les
 * quatre ne sont pas cochés, « Publier l'œuvre » reste inactif. Des cases qui
 * ne feraient rien seraient décoratives ; celles-ci retiennent un bouton.
 */
export const REVIEW_CHECKS = [
  { key: "cover", label: "Couverture conforme" },
  { key: "presentation", label: "Présentation relue" },
  { key: "file", label: "Fichier ouvert et vérifié" },
  { key: "price", label: "Prix cohérent" },
] as const;

export type ReviewCheckKey = (typeof REVIEW_CHECKS)[number]["key"];

export type ReviewChecks = Record<ReviewCheckKey, boolean>;

export const EMPTY_REVIEW_CHECKS: ReviewChecks = {
  cover: false,
  presentation: false,
  file: false,
  price: false,
};

/** Toutes les vérifications sont faites : la publication est déverrouillée. */
export function canPublishAfterReview(checks: ReviewChecks): boolean {
  return REVIEW_CHECKS.every((check) => checks[check.key]);
}

/**
 * L'écran de relecture n'a de sens que sur une œuvre qui attend une décision.
 *
 * `under_review` y figure aussi : c'est l'état qu'un éditeur pose en prenant
 * l'œuvre en main (`assertAllowedStatus`), et elle attend toujours la
 * décision de la plateforme.
 */
export function awaitsReviewDecision(status: WorkStatus): boolean {
  return status === "submitted" || status === "under_review";
}

/** Un refus sans motif n'est pas envoyable : l'auteur reçoit le motif par e-mail. */
export function isUsableRejectionReason(reason: string): boolean {
  return reason.trim().length >= 10;
}

/**
 * Statut de reversement d'une vente.
 *
 * Les intitulés vivent ici et non dans l'une des deux applications : l'espace
 * lecteur et le back-office montrent le même historique de ventes à la même
 * personne, et deux listes d'intitulés auraient fini par diverger.
 */
export const PAYOUT_STATUS_LABELS: Record<string, string> = {
  pending: "À verser",
  available: "Disponible",
  partially_paid: "Partiellement versé",
  paid: "Versé",
  cancelled: "Annulé",
};

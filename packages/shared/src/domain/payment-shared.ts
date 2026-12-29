/**
 * Séparé de `payments.ts` pour la même raison qu'`order-status-labels.ts` est
 * séparé d'`orders.ts` : `payments.ts` importe `next/headers`, que Next.js refuse
 * de voir atteindre un composant client, même transitivement. Ce fichier n'importe
 * rien de tel — le panneau de règlement, composant client, peut donc s'en servir.
 */

/** Code du prestataire de simulation, seul à proposer un règlement simulé. */
export const SIMULATION_PROVIDER_CODE = "fake";

export interface Payment {
  id: string;
  providerCode: string;
  status: string;
  expectedAmount: string;
  paidAmount: string | null;
  currency: string;
  checkoutUrl: string | null;
  paidAt: string | null;
  createdAt: string;
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  initialized: "Initialisée",
  pending: "En attente de règlement",
  successful: "Réglé",
  failed: "Échoué",
  cancelled: "Annulé",
  refunded: "Remboursé",
};

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS_LABELS[status] ?? status;
}

/**
 * Teinte d'affichage d'un statut de paiement — pendant de `orderStatusTone()`.
 *
 * `cancelled` et `refunded` restent neutres : ni l'un ni l'autre n'est un
 * échec, et les peindre en rouge ferait lire comme un problème un
 * remboursement obtenu ou une tentative abandonnée volontairement.
 */
export type PaymentStatusTone = "neutral" | "info" | "success" | "warning" | "danger";

const PAYMENT_STATUS_TONES: Record<string, PaymentStatusTone> = {
  initialized: "info",
  pending: "warning",
  successful: "success",
  failed: "danger",
  cancelled: "neutral",
  refunded: "neutral",
};

export function paymentStatusTone(status: string): PaymentStatusTone {
  return PAYMENT_STATUS_TONES[status] ?? "neutral";
}

/** Une tentative dans l'un de ces états attend encore une réponse du prestataire. */
export function isPaymentInFlight(payment: Pick<Payment, "status">): boolean {
  return payment.status === "initialized" || payment.status === "pending";
}

/**
 * Canal de paiement proposé par le prestataire : un opérateur Mobile Money.
 *
 * La liste vient toujours de l'API, qui la tient du prestataire — aucun code
 * d'opérateur n'est écrit en dur côté frontend, puisqu'il dépend du compte
 * marchand et des pays réellement ouverts.
 */
export interface PaymentChannel {
  code: string;
  label: string;
  /**
   * Pays du réseau (ISO 3166-1 alpha-2, ex. `CG`). Le prestataire couvre
   * plusieurs pays d'Afrique et un même compte marchand peut en servir
   * plusieurs : chaque canal porte donc le sien, et le pays du paiement se
   * déduit de l'opérateur choisi — il n'est jamais saisi ni supposé.
   */
  country: string;
  countryName: string;
  /** Devise de ce couple (pays, réseau), ex. `XAF` au Congo. */
  currency: string;
  /**
   * Le réseau exige un code que le lecteur obtient sur son téléphone **avant**
   * de payer (USSD). Sans ce code, le prestataire refuse l'initiation.
   */
  otpRequired: boolean;
  /** Marche à suivre pour obtenir ce code, telle que le prestataire la rédige. */
  otpInstructions: string;
}

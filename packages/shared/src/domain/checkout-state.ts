/**
 * Dérivation de l'écran de paiement à partir de l'état **serveur**.
 *
 * Le document validé dessine huit écrans et quatre états d'échec comme s'il
 * s'agissait de pages. Ce n'en sont pas : ce sont des lectures de l'état réel
 * d'une commande et de sa dernière tentative de paiement. Cette fonction est le
 * seul endroit qui décide lequel s'affiche, pour qu'aucun écran ne soit
 * atteignable autrement que par l'état qui le justifie.
 *
 * Règle non négociable : `succeeded` ne se déduit jamais d'un retour de
 * navigation depuis le prestataire, mais du statut de la commande, que seule
 * une notification signée (ou une interrogation directe du prestataire) fait
 * passer à `paid`.
 */

import { PAYABLE_STATUSES } from "./order-transitions";

export type PaymentStage =
  /** Écran 3 — « Comment souhaitez-vous payer ? » */
  | "choose_method"
  /** Écran 4 — « Nous préparons votre paiement ». */
  | "initializing"
  /** Écran 5 — « Validez sur votre téléphone ». */
  | "awaiting_customer"
  /** Écran 7 — « Votre paiement est confirmé ». */
  | "succeeded"
  /** État — « Le paiement n'a pas abouti ». */
  | "failed"
  /** État — « Vous avez annulé le paiement ». */
  | "cancelled"
  /** La commande n'attend plus de règlement (annulée, remboursée). */
  | "not_payable";

/**
 * Statuts de commande qui établissent que le règlement a eu lieu.
 *
 * `paid` et ses suites : une commande expédiée a forcément été payée, et son
 * écran de paiement doit continuer de le dire plutôt que de reproposer un
 * règlement.
 */
const SETTLED_ORDER_STATUSES = ["paid", "processing", "shipped", "delivered"];

/** Une tentative dans l'un de ces états attend encore une réponse. */
function isInFlight(status: string): boolean {
  return status === "initialized" || status === "pending";
}

export function paymentStage(
  orderStatus: string,
  /** Tentatives de la commande, la plus récente en tête (ordre de l'API). */
  payments: readonly { status: string }[],
): PaymentStage {
  if (SETTLED_ORDER_STATUSES.includes(orderStatus)) {
    return "succeeded";
  }

  // Une tentative encore en vol prime sur tout le reste : tant que le
  // prestataire n'a pas tranché, reproposer un moyen de paiement inviterait à
  // payer deux fois.
  const inFlight = payments.find((payment) => isInFlight(payment.status));
  if (inFlight) {
    return inFlight.status === "initialized" ? "initializing" : "awaiting_customer";
  }

  if (!PAYABLE_STATUSES.includes(orderStatus)) {
    return "not_payable";
  }

  const last = payments[0];
  if (last?.status === "cancelled") return "cancelled";
  if (last?.status === "failed") return "failed";

  return "choose_method";
}

/** Vrai si l'écran doit proposer de (re)lancer un règlement. */
export function canStartPayment(stage: PaymentStage): boolean {
  return stage === "choose_method" || stage === "failed" || stage === "cancelled";
}

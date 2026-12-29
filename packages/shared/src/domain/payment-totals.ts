import { isPaymentInFlight, type Payment } from "./payment-shared";
import { PAYABLE_STATUSES } from "./order-transitions";

/**
 * Le statut d'une tentative, lu à la lumière de la commande qui la porte.
 *
 * Une tentative reste parfois `pending` dans la base : le prestataire n'a
 * jamais répondu, et la commande a été annulée ou réglée autrement entre-temps.
 * Annoncer qu'elle attend encore serait faux — c'est exactement la raison pour
 * laquelle `paymentStage()` regarde le statut de commande avant les tentatives.
 * Elle devient donc « abandonnée », ce qu'elle est : aucun montant n'a été
 * débité, et plus rien ne viendra.
 *
 * Seules les tentatives **en vol** sont concernées. Un échec reste un échec, un
 * règlement reste un règlement, quelle que soit la suite donnée à la commande.
 */
export function effectivePaymentStatus(
  payment: Pick<Payment, "status">,
  orderStatus: string,
): string {
  if (!isPaymentInFlight(payment)) return payment.status;
  return PAYABLE_STATUSES.includes(orderStatus) ? payment.status : "cancelled";
}

/*
 * Les trois totaux que le document validé pose en tête de « Mes paiements » :
 * ce qui a été réglé, ce qui attend encore, ce qui n'a pas abouti.
 *
 * Fonction pure et testée, parce qu'une statistique affichée à un lecteur doit
 * être vérifiable. Elle ne compte que des tentatives réellement reçues de
 * l'API : aucun chiffre n'est estimé, et un ensemble partiel produit un total
 * partiel — c'est à l'écran de dire sur quoi il porte.
 *
 * Le document intitule la troisième tuile « Expiré ». `PaymentStatus` ne
 * connaît pas cette valeur (tâche backend B5) : la tuile regroupe donc ce que
 * l'API sait dire — échoué et annulé — sous un titre qui ne promet rien de
 * plus.
 */

export interface PaymentTotals {
  /** Somme des montants réellement débités, en chaîne décimale. */
  settled: string;
  settledCount: number;
  /** Somme attendue des tentatives encore en vol. */
  inFlight: string;
  inFlightCount: number;
  /** Somme attendue des tentatives échouées ou abandonnées — jamais débitée. */
  unsettled: string;
  unsettledCount: number;
}

type AmountSource = Pick<Payment, "status" | "paidAmount" | "expectedAmount">;

export function paymentTotals(payments: AmountSource[]): PaymentTotals {
  let settled = 0;
  let settledCount = 0;
  let inFlight = 0;
  let inFlightCount = 0;
  let unsettled = 0;
  let unsettledCount = 0;

  for (const payment of payments) {
    if (payment.status === "successful" || payment.status === "refunded") {
      // Le montant débité fait foi : un prestataire peut encaisser autre chose
      // que le montant attendu, et c'est alors lui qui apparaît sur le relevé.
      settled += toCents(payment.paidAmount ?? payment.expectedAmount);
      settledCount += 1;
      continue;
    }

    if (isPaymentInFlight(payment)) {
      inFlight += toCents(payment.expectedAmount);
      inFlightCount += 1;
      continue;
    }

    unsettled += toCents(payment.expectedAmount);
    unsettledCount += 1;
  }

  return {
    settled: fromCents(settled),
    settledCount,
    inFlight: fromCents(inFlight),
    inFlightCount,
    unsettled: fromCents(unsettled),
    unsettledCount,
  };
}

/**
 * Montants additionnés en centimes **entiers**, jamais en flottants décimaux
 * (règle métier n° 12) : `0.1 + 0.2` ne vaut pas `0.3` en IEEE 754, et une somme
 * d'argent affichée à un lecteur ne doit pas dériver d'un centime par ligne.
 *
 * Des entiers suffisent sans recourir à `BigInt`, que la cible TypeScript du
 * site n'autorise pas : `Number.MAX_SAFE_INTEGER` couvre 90 000 milliards de
 * centimes, soit très au-delà de ce qu'un lecteur cumulera jamais.
 */
function toCents(amount: string): number {
  const [whole = "0", fraction = ""] = amount.trim().split(".");
  const cents = `${fraction}00`.slice(0, 2);
  const negative = whole.startsWith("-");
  const digits = whole.replace("-", "") || "0";
  const magnitude = Number(`${digits}${cents}`);
  if (!Number.isFinite(magnitude)) return 0;
  return negative ? -magnitude : magnitude;
}

function fromCents(cents: number): string {
  const negative = cents < 0;
  const magnitude = Math.abs(cents);
  const whole = Math.floor(magnitude / 100);
  const fraction = String(magnitude % 100).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

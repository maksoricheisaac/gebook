import { isPaymentInFlight, type Payment } from "./payment-shared";

/*
 * Suivi d'une commande — le « Suivi » du document validé, qui aligne quatre
 * étapes : commande créée, demande envoyée à l'opérateur, confirmation du
 * paiement, ajout à la bibliothèque.
 *
 * Fonction pure, dans `shared/domain/` plutôt que dans la page : c'est la seule
 * façon de la tester sans monter de serveur, et le même suivi sert l'écran
 * « Commande — détail » et l'écran « Commande — en attente », qui ne sont qu'un
 * seul écran dans deux états.
 *
 * Chaque étape ne porte que des horodatages **réels**. Le document fait figurer
 * une « dernière vérification à 20:40 » sous l'étape de confirmation : l'API ne
 * conserve aucune date de dernière interrogation du prestataire
 * (`PaymentResponse` n'expose que `createdAt` et `paidAt`), donc cette précision
 * n'est pas écrite ici plutôt qu'estimée.
 */

export type StepState = "done" | "current" | "pending" | "failed" | "cancelled";

export interface TimelineStep {
  key: string;
  label: string;
  /** Horodatage de l'étape, `null` tant qu'elle n'a pas eu lieu. */
  at: string | null;
  /** Ce qui s'affiche à la place de la date quand il n'y en a pas encore. */
  note?: string;
  state: StepState;
}

export interface TimelineOrder {
  createdAt: string;
  status: string;
  paidAt: string | null;
  cancelledAt: string | null;
  /** Vrai si au moins un article ouvre un accès numérique (format non broché). */
  hasDigitalItem: boolean;
}

/** Statuts où le règlement est acquis, quoi qu'il advienne ensuite. */
const SETTLED = ["paid", "processing", "shipped", "delivered", "refunded"];

/**
 * Les quatre étapes du suivi, dans l'ordre, telles que la commande et ses
 * tentatives de paiement les établissent.
 *
 * `libraryGrantedAt` distingue trois situations, parce qu'elles ne disent pas
 * la même chose au lecteur :
 *
 * - une date — l'accès est ouvert, et on sait quand ;
 * - `null` — la bibliothèque a été lue et l'accès n'y est pas encore ;
 * - `undefined` — la bibliothèque n'a pas pu être lue. L'étape s'appuie alors
 *   sur la date de règlement, sans rien affirmer de plus : l'accès numérique
 *   est ouvert dans la **même transaction** que le passage à `paid` côté API
 *   (`payment-webhook.service.ts`), ce qui rend l'affirmation sûre pour une
 *   commande réglée — mais pas la minute exacte.
 */
export function orderTimeline(
  order: TimelineOrder,
  payments: Payment[],
  libraryGrantedAt?: string | null,
): TimelineStep[] {
  const steps: TimelineStep[] = [
    { key: "created", label: "Commande créée", at: order.createdAt, state: "done" },
  ];

  // `GET /orders/:n/payments` rend les tentatives de la plus récente à la plus
  // ancienne : la première demande partie est donc la dernière du tableau.
  const firstAttempt = payments.at(-1);
  const lastAttempt = payments[0];

  steps.push({
    key: "requested",
    label: "Demande envoyée à l’opérateur",
    at: firstAttempt?.createdAt ?? null,
    ...(firstAttempt ? {} : { note: "Au moment du règlement" }),
    state: firstAttempt ? "done" : "pending",
  });

  if (order.status === "cancelled") {
    steps.push({
      key: "cancelled",
      label: "Commande annulée",
      at: order.cancelledAt,
      state: "cancelled",
    });
    return steps;
  }

  const settledPayment = payments.find((payment) => payment.status === "successful");
  const settled = SETTLED.includes(order.status) || settledPayment !== undefined;
  const inFlight = payments.find(isPaymentInFlight);

  if (settled) {
    steps.push({
      key: "settled",
      label: "Paiement confirmé",
      at: order.paidAt ?? settledPayment?.paidAt ?? null,
      state: "done",
    });
  } else if (inFlight) {
    steps.push({
      key: "settled",
      label: "Confirmation de l’opérateur",
      at: null,
      note: "En attente de la réponse de l’opérateur",
      state: "current",
    });
  } else if (lastAttempt?.status === "failed" || order.status === "failed") {
    steps.push({
      key: "settled",
      label: "Paiement échoué",
      at: lastAttempt?.createdAt ?? null,
      state: "failed",
    });
  } else if (lastAttempt?.status === "cancelled") {
    steps.push({
      key: "settled",
      label: "Paiement abandonné",
      at: lastAttempt.createdAt,
      state: "cancelled",
    });
  } else {
    steps.push({
      key: "settled",
      label: "Confirmation du paiement",
      at: null,
      note: "Après l’envoi de la demande",
      state: "pending",
    });
  }

  if (order.hasDigitalItem) {
    steps.push(libraryStep(settled, order.paidAt, libraryGrantedAt));
  }

  return steps;
}

function libraryStep(
  settled: boolean,
  paidAt: string | null,
  grantedAt: string | null | undefined,
): TimelineStep {
  if (!settled) {
    return {
      key: "library",
      label: "Ajout à la bibliothèque",
      at: null,
      note: "Après confirmation du paiement",
      state: "pending",
    };
  }

  if (grantedAt === null) {
    return {
      key: "library",
      label: "Ajout à la bibliothèque",
      at: null,
      note: "Vos accès sont en cours d’ouverture",
      state: "current",
    };
  }

  return {
    key: "library",
    label: "Livre ajouté à la bibliothèque",
    at: grantedAt ?? paidAt,
    state: "done",
  };
}

/**
 * L'« Historique » d'une tentative de paiement, tel que le document validé
 * l'aligne : transaction créée, attente de validation, issue.
 *
 * Deux horodatages seulement existent (`createdAt`, `paidAt`) : le document en
 * montre trois, à la seconde près. Les étapes intermédiaires portent donc une
 * mention plutôt qu'une heure inventée — `PaymentEvent` existe côté base mais
 * n'est lisible que par l'administration, jamais par le lecteur.
 */
export function paymentTimeline(
  payment: Pick<Payment, "status" | "createdAt" | "paidAt">,
): TimelineStep[] {
  const steps: TimelineStep[] = [
    { key: "created", label: "Transaction créée", at: payment.createdAt, state: "done" },
  ];

  switch (payment.status) {
    case "initialized":
      steps.push({
        key: "awaiting",
        label: "Demande d’ouverture envoyée",
        at: null,
        note: "En attente de l’opérateur",
        state: "current",
      });
      break;

    case "pending":
      steps.push({
        key: "awaiting",
        label: "En attente de validation",
        at: null,
        note: "À valider sur votre téléphone",
        state: "current",
      });
      break;

    case "successful":
    case "refunded":
      steps.push({
        key: "awaiting",
        label: "En attente de validation",
        at: null,
        note: "Étape franchie",
        state: "done",
      });
      steps.push({
        key: "settled",
        label: "Validée par l’opérateur",
        at: payment.paidAt,
        ...(payment.paidAt ? {} : { note: "Date non communiquée" }),
        state: "done",
      });
      if (payment.status === "refunded") {
        steps.push({
          key: "refunded",
          label: "Remboursée",
          at: null,
          note: "Le montant vous a été rendu",
          state: "done",
        });
      }
      break;

    case "failed":
      steps.push({
        key: "settled",
        label: "Refusée par l’opérateur",
        at: null,
        note: "Aucun montant débité",
        state: "failed",
      });
      break;

    case "cancelled":
      steps.push({
        key: "settled",
        label: "Transaction abandonnée",
        at: null,
        note: "Aucun montant débité",
        state: "cancelled",
      });
      break;

    default:
      // Un statut que le frontend ne connaît pas ne doit pas disparaître de
      // l'historique : il s'y inscrit comme non interprété.
      steps.push({
        key: "settled",
        label: "Issue inconnue",
        at: null,
        note: "Contactez l’assistance",
        state: "current",
      });
  }

  return steps;
}

/** Un format broché est préparé puis remis : il n'entre jamais en bibliothèque. */
export function hasDigitalItem(items: { formatType: string }[]): boolean {
  return items.some((item) => item.formatType !== "paper");
}

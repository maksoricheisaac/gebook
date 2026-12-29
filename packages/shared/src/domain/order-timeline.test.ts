import { describe, expect, it } from "vitest";

import {
  hasDigitalItem,
  orderTimeline,
  paymentTimeline,
  type TimelineOrder,
} from "./order-timeline";
import type { Payment } from "./payment-shared";

const CREATED = "2026-12-28T14:29:00.000Z";
const SENT = "2026-12-28T14:30:00.000Z";
const PAID = "2026-12-28T14:32:00.000Z";
const GRANTED = "2026-12-28T14:32:01.000Z";

function order(overrides: Partial<TimelineOrder> = {}): TimelineOrder {
  return {
    createdAt: CREATED,
    status: "awaiting_payment",
    paidAt: null,
    cancelledAt: null,
    hasDigitalItem: true,
    ...overrides,
  };
}

function attempt(status: string, overrides: Partial<Payment> = {}): Payment {
  return {
    id: "p1",
    providerCode: "fake",
    status,
    expectedAmount: "6500.00",
    paidAmount: null,
    currency: "XAF",
    checkoutUrl: null,
    paidAt: null,
    createdAt: SENT,
    ...overrides,
  };
}

const keys = (steps: { key: string }[]) => steps.map((step) => step.key);
const states = (steps: { state: string }[]) => steps.map((step) => step.state);

describe("orderTimeline", () => {
  it("n'annonce aucune demande tant qu'aucune tentative n'existe", () => {
    const steps = orderTimeline(order(), []);

    expect(keys(steps)).toEqual(["created", "requested", "settled", "library"]);
    expect(states(steps)).toEqual(["done", "pending", "pending", "pending"]);
    expect(steps[1]?.at).toBeNull();
    expect(steps[1]?.note).toBe("Au moment du règlement");
  });

  it("date la demande sur la tentative la plus ancienne, pas la plus récente", () => {
    // `GET /orders/:n/payments` rend la plus récente en tête : une reprise de
    // paiement ne doit pas faire reculer la date de la première demande.
    const steps = orderTimeline(order(), [
      attempt("pending", { id: "p2", createdAt: "2026-12-28T15:00:00.000Z" }),
      attempt("failed", { id: "p1", createdAt: SENT }),
    ]);

    expect(steps[1]?.at).toBe(SENT);
    expect(steps[1]?.state).toBe("done");
  });

  it("fait primer la tentative en vol sur une tentative échouée plus ancienne", () => {
    const steps = orderTimeline(order(), [attempt("pending"), attempt("failed")]);

    expect(steps[2]).toMatchObject({
      label: "Confirmation de l’opérateur",
      state: "current",
      at: null,
    });
  });

  it("date le règlement et l'ouverture de l'accès sur une commande réglée", () => {
    const steps = orderTimeline(
      order({ status: "paid", paidAt: PAID }),
      [attempt("successful", { paidAt: PAID, paidAmount: "6500.00" })],
      GRANTED,
    );

    expect(steps[2]).toMatchObject({ label: "Paiement confirmé", at: PAID });
    expect(steps[3]).toMatchObject({
      label: "Livre ajouté à la bibliothèque",
      at: GRANTED,
      state: "done",
    });
  });

  it("dit l'accès en cours d'ouverture quand la bibliothèque a été lue sans le trouver", () => {
    const steps = orderTimeline(order({ status: "paid", paidAt: PAID }), [], null);

    expect(steps[3]).toMatchObject({
      state: "current",
      note: "Vos accès sont en cours d’ouverture",
      at: null,
    });
  });

  it("retombe sur la date de règlement quand la bibliothèque n'a pas pu être lue", () => {
    // `undefined` : lecture impossible. L'accès numérique est ouvert dans la
    // même transaction que le passage à `paid`, l'étape est donc acquise — seule
    // la minute exacte manque.
    const steps = orderTimeline(order({ status: "paid", paidAt: PAID }), []);

    expect(steps[3]).toMatchObject({ state: "done", at: PAID });
  });

  it("n'ajoute aucune étape de bibliothèque pour une commande entièrement brochée", () => {
    const steps = orderTimeline(order({ hasDigitalItem: false }), []);

    expect(keys(steps)).toEqual(["created", "requested", "settled"]);
  });

  it("arrête le suivi à l'annulation", () => {
    const steps = orderTimeline(order({ status: "cancelled", cancelledAt: PAID }), [
      attempt("cancelled"),
    ]);

    expect(keys(steps)).toEqual(["created", "requested", "cancelled"]);
    expect(steps[2]).toMatchObject({ label: "Commande annulée", at: PAID });
  });

  it("marque l'échec sur la dernière tentative", () => {
    const steps = orderTimeline(order({ status: "failed" }), [attempt("failed")]);

    expect(steps[2]).toMatchObject({ label: "Paiement échoué", state: "failed" });
  });

  it("tient le règlement pour acquis dès que le statut de commande l'établit", () => {
    // Une commande expédiée a forcément été réglée, même si la tentative
    // correspondante n'est plus dans la liste.
    const steps = orderTimeline(order({ status: "shipped", paidAt: PAID }), []);

    expect(steps[2]).toMatchObject({ label: "Paiement confirmé", at: PAID });
  });
});

describe("paymentTimeline", () => {
  it("s'arrête à l'attente tant que l'opérateur n'a pas répondu", () => {
    const steps = paymentTimeline({ status: "pending", createdAt: SENT, paidAt: null });

    expect(keys(steps)).toEqual(["created", "awaiting"]);
    expect(steps[1]).toMatchObject({ state: "current", at: null });
  });

  it("date la validation sur le débit réel", () => {
    const steps = paymentTimeline({
      status: "successful",
      createdAt: SENT,
      paidAt: PAID,
    });

    expect(keys(steps)).toEqual(["created", "awaiting", "settled"]);
    expect(steps[2]).toMatchObject({ at: PAID, state: "done" });
  });

  it("ajoute le remboursement après la validation", () => {
    const steps = paymentTimeline({ status: "refunded", createdAt: SENT, paidAt: PAID });

    expect(keys(steps)).toEqual(["created", "awaiting", "settled", "refunded"]);
  });

  it("dit l'absence de débit sur un échec comme sur un abandon", () => {
    for (const status of ["failed", "cancelled"]) {
      const steps = paymentTimeline({ status, createdAt: SENT, paidAt: null });
      expect(steps[1]?.note).toBe("Aucun montant débité");
    }
  });

  it("n'escamote pas un statut inconnu", () => {
    // `expired` existera peut-être un jour (tâche backend B5) : d'ici là, il ne
    // doit ni être lu comme un échec ni disparaître de l'historique.
    const steps = paymentTimeline({ status: "expired", createdAt: SENT, paidAt: null });

    expect(steps[1]).toMatchObject({ label: "Issue inconnue", state: "current" });
  });
});

describe("hasDigitalItem", () => {
  it("ne compte pas le broché", () => {
    expect(hasDigitalItem([{ formatType: "paper" }])).toBe(false);
    expect(hasDigitalItem([{ formatType: "paper" }, { formatType: "pdf" }])).toBe(true);
    expect(hasDigitalItem([])).toBe(false);
  });
});

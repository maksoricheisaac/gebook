import { describe, expect, it } from "vitest";

import { effectivePaymentStatus, paymentTotals } from "./payment-totals";

const amount = (
  status: string,
  expectedAmount: string,
  paidAmount: string | null = null,
) => ({ status, expectedAmount, paidAmount });

describe("paymentTotals", () => {
  it("ne compte rien sur une liste vide", () => {
    expect(paymentTotals([])).toEqual({
      settled: "0.00",
      settledCount: 0,
      inFlight: "0.00",
      inFlightCount: 0,
      unsettled: "0.00",
      unsettledCount: 0,
    });
  });

  it("range chaque statut dans le bon total", () => {
    const totals = paymentTotals([
      amount("successful", "6500.00", "6500.00"),
      amount("pending", "4500.00"),
      amount("initialized", "1000.00"),
      amount("failed", "5500.00"),
      amount("cancelled", "2000.00"),
      amount("refunded", "3000.00", "3000.00"),
    ]);

    expect(totals.settled).toBe("9500.00");
    expect(totals.settledCount).toBe(2);
    expect(totals.inFlight).toBe("5500.00");
    expect(totals.inFlightCount).toBe(2);
    expect(totals.unsettled).toBe("7500.00");
    expect(totals.unsettledCount).toBe(2);
  });

  it("retient le montant débité plutôt que le montant attendu", () => {
    // Un prestataire peut encaisser autre chose que ce qui était attendu :
    // c'est le débit réel qui apparaît sur le relevé du lecteur.
    const totals = paymentTotals([amount("successful", "6500.00", "6400.00")]);

    expect(totals.settled).toBe("6400.00");
  });

  it("retombe sur le montant attendu quand le débit n'est pas renseigné", () => {
    const totals = paymentTotals([amount("successful", "6500.00", null)]);

    expect(totals.settled).toBe("6500.00");
  });

  it("additionne les centimes sans dériver", () => {
    // Le piège des flottants : 0.1 + 0.2 ne vaut pas 0.3 en IEEE 754.
    const totals = paymentTotals([
      amount("successful", "0.10", "0.10"),
      amount("successful", "0.20", "0.20"),
    ]);

    expect(totals.settled).toBe("0.30");
  });

  it("tolère un montant sans décimale et un statut inconnu", () => {
    // Un statut que le frontend ne connaît pas ne doit ni disparaître ni être
    // compté comme réglé : il rejoint « non abouti », le total le plus prudent.
    const totals = paymentTotals([amount("expired", "5500")]);

    expect(totals.unsettled).toBe("5500.00");
    expect(totals.settled).toBe("0.00");
  });
});

describe("effectivePaymentStatus", () => {
  it("laisse la tentative en vol tant que la commande est payable", () => {
    expect(effectivePaymentStatus({ status: "pending" }, "awaiting_payment")).toBe(
      "pending",
    );
    expect(effectivePaymentStatus({ status: "initialized" }, "pending")).toBe(
      "initialized",
    );
    // Une commande en échec reste payable : la reprise passe par là.
    expect(effectivePaymentStatus({ status: "pending" }, "failed")).toBe("pending");
  });

  it("abandonne la tentative en vol sur une commande qui n'attend plus rien", () => {
    // Le défaut constaté en recette : une commande annulée affichait encore
    // « En attente de règlement » et proposait de vérifier le paiement.
    expect(effectivePaymentStatus({ status: "pending" }, "cancelled")).toBe("cancelled");
    expect(effectivePaymentStatus({ status: "initialized" }, "paid")).toBe("cancelled");
  });

  it("ne retouche jamais une issue déjà connue", () => {
    for (const status of ["successful", "failed", "cancelled", "refunded"]) {
      expect(effectivePaymentStatus({ status }, "cancelled")).toBe(status);
      expect(effectivePaymentStatus({ status }, "awaiting_payment")).toBe(status);
    }
  });
});

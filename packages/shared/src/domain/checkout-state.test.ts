import { describe, expect, it } from "vitest";

import { canStartPayment, paymentStage } from "./checkout-state";

const attempt = (status: string) => ({ status });

describe("paymentStage", () => {
  it("propose un moyen de paiement sur une commande neuve", () => {
    expect(paymentStage("pending", [])).toBe("choose_method");
    expect(paymentStage("awaiting_payment", [])).toBe("choose_method");
  });

  it("distingue l'initialisation de l'attente de validation", () => {
    expect(paymentStage("awaiting_payment", [attempt("initialized")])).toBe(
      "initializing",
    );
    expect(paymentStage("awaiting_payment", [attempt("pending")])).toBe(
      "awaiting_customer",
    );
  });

  it("fait primer une tentative en vol sur une tentative échouée plus ancienne", () => {
    expect(
      paymentStage("awaiting_payment", [attempt("pending"), attempt("failed")]),
    ).toBe("awaiting_customer");
  });

  it("n'annonce un règlement que sur un statut de commande qui l'établit", () => {
    expect(paymentStage("paid", [])).toBe("succeeded");
    // Une commande expédiée a forcément été réglée.
    expect(paymentStage("shipped", [])).toBe("succeeded");
    // Et surtout : une tentative « successful » ne suffit pas tant que la
    // commande n'a pas basculé côté serveur.
    expect(paymentStage("awaiting_payment", [attempt("successful")])).toBe(
      "choose_method",
    );
  });

  it("lit l'échec et l'annulation sur la dernière tentative", () => {
    expect(paymentStage("failed", [attempt("failed")])).toBe("failed");
    expect(paymentStage("awaiting_payment", [attempt("cancelled")])).toBe("cancelled");
  });

  it("ne propose plus rien sur une commande qui n'attend plus de paiement", () => {
    expect(paymentStage("cancelled", [])).toBe("not_payable");
    expect(paymentStage("refunded", [attempt("refunded")])).toBe("not_payable");
  });

  it("ignore une tentative annulée sur une commande elle-même annulée", () => {
    // L'annulation de la commande prime : reprendre le paiement est impossible.
    expect(paymentStage("cancelled", [attempt("cancelled")])).toBe("not_payable");
  });
});

describe("canStartPayment", () => {
  it("n'autorise une tentative que depuis les trois états qui la permettent", () => {
    expect(canStartPayment("choose_method")).toBe(true);
    expect(canStartPayment("failed")).toBe(true);
    expect(canStartPayment("cancelled")).toBe(true);
    expect(canStartPayment("initializing")).toBe(false);
    expect(canStartPayment("awaiting_customer")).toBe(false);
    expect(canStartPayment("succeeded")).toBe(false);
    expect(canStartPayment("not_payable")).toBe(false);
  });
});

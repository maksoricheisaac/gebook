import { describe, expect, it } from "vitest";

import { parseFormData } from "@/src/lib/actions/form-validation";
import {
  cancelOrderSchema,
  simulatePaymentSchema,
  startPaymentSchema,
} from "@/src/lib/actions/payment.schema";

/** Construit le `FormData` que le navigateur enverrait. */
function formData(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    data.set(key, value);
  }
  return data;
}

describe("startPaymentSchema", () => {
  /**
   * Le code de confirmation n'est exigé que par certains réseaux : le schéma
   * ne le rend jamais obligatoire, il en vérifie seulement la forme.
   */
  it("accepte un code de confirmation", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({
        orderNumber: "CMD-0001",
        customerPhone: "242066600000",
        providerChannel: "wave_sn",
        otp: " 123456 ",
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.otp).toBe("123456");
  });

  it("refuse un code de confirmation mal formé", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({ orderNumber: "CMD-0001", otp: "12;34" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.otp).toMatch(/chiffres ou des lettres/);
  });

  it("accepte une demande complète et normalise le numéro", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({
        orderNumber: "CMD-0001",
        customerPhone: "+242 06 660 00 00",
        providerChannel: "mtn_cg",
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Le « + » et les espaces disparaissent : c'est le format attendu par l'API.
    expect(result.data.customerPhone).toBe("242066600000");
    expect(result.data.providerChannel).toBe("mtn_cg");
  });

  it("normalise aussi la forme 00 du préfixe international", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({ orderNumber: "CMD-0001", customerPhone: "00242-06.660.00.00" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.customerPhone).toBe("242066600000");
  });

  /**
   * Le repli de l'API (le numéro enregistré sur le compte du lecteur) ne doit
   * rester atteignable que si le champ est bel et bien vide.
   */
  it("laisse passer un numéro vide, pour que le repli de l'API s'applique", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({ orderNumber: "CMD-0001", customerPhone: "" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.customerPhone).toBe("");
  });

  it("refuse un numéro qui ne peut pas être international", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({ orderNumber: "CMD-0001", customerPhone: "06 66" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.customerPhone).toMatch(/format international/);
  });

  it("refuse un numéro contenant des lettres", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({ orderNumber: "CMD-0001", customerPhone: "242ABC6600000" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.customerPhone).toBeDefined();
  });

  // Le code part tel quel dans l'URL d'un appel prestataire : sa forme est
  // vérifiée avant, même si l'API la vérifie aussi.
  it("refuse un code de réseau mal formé", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({ orderNumber: "CMD-0001", providerChannel: "MTN CG" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.providerChannel).toMatch(/opérateur/);
  });

  it("refuse une demande sans numéro de commande", () => {
    const result = parseFormData(startPaymentSchema, formData({}));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.orderNumber).toBe("Commande introuvable.");
  });

  /**
   * Chaque champ fautif doit porter son propre message : c'est ce qui permet de
   * l'afficher à côté du champ plutôt qu'en bloc au-dessus du formulaire.
   */
  it("rend une erreur par champ, et non un message global", () => {
    const result = parseFormData(
      startPaymentSchema,
      formData({
        orderNumber: "CMD-0001",
        customerPhone: "abc",
        providerChannel: "Orange!",
      }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.fieldErrors).sort()).toEqual([
      "customerPhone",
      "providerChannel",
    ]);
    expect(result.fieldErrors._form).toBeUndefined();
  });
});

describe("simulatePaymentSchema", () => {
  const paymentId = "0f1e2d3c-4b5a-4968-8778-66554433221f";

  it("accepte les deux issues que le pilote de simulation sait produire", () => {
    for (const outcome of ["successful", "failed"]) {
      const result = parseFormData(
        simulatePaymentSchema,
        formData({ orderNumber: "CMD-0001", paymentId, outcome }),
      );
      expect(result.ok).toBe(true);
    }
  });

  it("refuse une issue inventée", () => {
    const result = parseFormData(
      simulatePaymentSchema,
      formData({ orderNumber: "CMD-0001", paymentId, outcome: "refunded" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.outcome).toMatch(/issue inconnue/);
  });

  // L'identifiant part dans un chemin d'URL : une valeur arbitraire n'a rien à
  // y faire.
  it("refuse un identifiant de paiement qui n'est pas un UUID", () => {
    const result = parseFormData(
      simulatePaymentSchema,
      formData({
        orderNumber: "CMD-0001",
        paymentId: "../../admin",
        outcome: "successful",
      }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.paymentId).toMatch(/informations manquantes/);
  });
});

describe("cancelOrderSchema", () => {
  it("accepte un numéro de commande", () => {
    expect(
      parseFormData(cancelOrderSchema, formData({ orderNumber: "CMD-0001" })).ok,
    ).toBe(true);
  });

  it("refuse un numéro vide", () => {
    const result = parseFormData(cancelOrderSchema, formData({ orderNumber: "  " }));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.orderNumber).toBe("Commande introuvable.");
  });
});

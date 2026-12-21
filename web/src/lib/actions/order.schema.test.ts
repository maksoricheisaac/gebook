import { describe, expect, it } from "vitest";

import {
  parseFormData,
  parseInput,
  toApiFieldErrors,
} from "@/src/lib/actions/form-validation";
import { checkoutCartSchema, purchaseSchema } from "@/src/lib/actions/order.schema";
import { contactSchema } from "@/src/lib/actions/contact.schema";
import { createTenantSchema, tenantIdSchema } from "@/src/lib/actions/tenant.schema";

const FORMAT_ID = "3f7b5f1e-6f0b-4d2a-9c1e-8a2b4c6d8e0f";

function formData(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    data.set(key, value);
  }
  return data;
}

describe("purchaseSchema", () => {
  it("accepte un achat sans adresse de remise", () => {
    const result = parseFormData(
      purchaseSchema,
      formData({ workFormatId: FORMAT_ID, workSlug: "mon-livre" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.recipientName).toBeUndefined();
  });

  it("refuse un identifiant de format qui n’en est pas un", () => {
    const result = parseFormData(
      purchaseSchema,
      formData({ workFormatId: "../../admin" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.workFormatId).toMatch(/choisir un format/);
  });

  /** Ce slug finit encodé dans une URL de retour après reconnexion. */
  it("refuse un slug qui n’est pas un slug", () => {
    const result = parseFormData(
      purchaseSchema,
      formData({ workFormatId: FORMAT_ID, workSlug: "https://ailleurs.test" }),
    );

    expect(result.ok).toBe(false);
  });

  it("ramène un champ de remise vide à une absence", () => {
    const result = parseFormData(
      purchaseSchema,
      formData({ workFormatId: FORMAT_ID, deliveryCity: "   " }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.deliveryCity).toBeUndefined();
  });
});

describe("checkoutCartSchema", () => {
  it("accepte un panier valide", () => {
    const result = parseInput(checkoutCartSchema, {
      items: [{ workFormatId: FORMAT_ID, quantity: 2 }],
      delivery: {},
    });

    expect(result.ok).toBe(true);
  });

  it("refuse un panier vide", () => {
    const result = parseInput(checkoutCartSchema, { items: [], delivery: {} });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toMatch(/panier est vide/);
  });

  // Le panier vit en `localStorage` : une quantité négociée côté client est la
  // première chose qu'on essaie de forger.
  it("refuse une quantité hors bornes", () => {
    const result = parseInput(checkoutCartSchema, {
      items: [{ workFormatId: FORMAT_ID, quantity: 0 }],
      delivery: {},
    });

    expect(result.ok).toBe(false);
  });
});

describe("tenantIdSchema", () => {
  it("refuse un identifiant forgé", () => {
    const result = parseInput(tenantIdSchema, "../../tenants");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toBe("Espace introuvable.");
  });
});

describe("createTenantSchema", () => {
  const VALID = {
    name: "Éditions du Fleuve",
    slug: "editions-du-fleuve",
    type: "publishing_house",
    description: "",
    acceptTerms: "on",
  };

  it("accepte un espace valide", () => {
    const result = parseFormData(createTenantSchema, formData(VALID));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.description).toBeUndefined();
  });

  it("refuse un slug avec des majuscules ou des espaces", () => {
    const result = parseFormData(
      createTenantSchema,
      formData({ ...VALID, slug: "Editions du Fleuve" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.slug).toMatch(/minuscules/);
  });

  it("refuse un type d’espace inconnu", () => {
    const result = parseFormData(
      createTenantSchema,
      formData({ ...VALID, type: "banque" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.type).toMatch(/invalide/);
  });
});

describe("contactSchema", () => {
  const VALID = {
    name: "Awa Sossou",
    email: "awa@example.test",
    subject: "Question générale",
    message: "Bonjour, j’aimerais des précisions sur une commande.",
  };

  it("accepte un message valide", () => {
    expect(parseFormData(contactSchema, formData(VALID)).ok).toBe(true);
  });

  it("refuse un sujet absent de la liste", () => {
    const result = parseFormData(
      contactSchema,
      formData({ ...VALID, subject: "Autre chose" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.subject).toBe("Sujet invalide.");
  });

  it("refuse un message trop court", () => {
    const result = parseFormData(
      contactSchema,
      formData({ ...VALID, message: "Bonjour" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.message).toMatch(/entre 10 et 4000/);
  });
});

describe("toApiFieldErrors", () => {
  /**
   * Les formulaires lisent `fieldErrors?.champ?.[0]`, forme héritée des erreurs
   * de l'API : une erreur de saisie doit s'afficher au même endroit, qu'elle
   * vienne d'ici ou de là-bas.
   */
  it("enveloppe chaque message dans un tableau", () => {
    expect(toApiFieldErrors({ email: "Adresse invalide." })).toEqual({
      fieldErrors: { email: ["Adresse invalide."] },
    });
  });

  it("sort l’erreur sans champ vers « error »", () => {
    expect(toApiFieldErrors({ _form: "Envoi invalide." })).toEqual({
      error: "Envoi invalide.",
    });
  });
});

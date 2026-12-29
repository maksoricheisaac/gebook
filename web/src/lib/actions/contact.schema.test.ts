import { describe, expect, it } from "vitest";

import { parseFormData } from "@/src/lib/actions/form-validation";
import { contactSchema, toContactPayload } from "./contact.schema";

function formData(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    data.set(key, value);
  }
  return data;
}

const VALID = {
  firstName: "Naomi",
  lastName: "Itoua",
  email: "naomi.itoua@exemple.test",
  subject: "Aide avec une commande",
  orderNumber: "",
  message: "Ma commande est restée en attente depuis hier soir.",
};

describe("contactSchema", () => {
  it("accepte un envoi complet", () => {
    expect(contactSchema.safeParse(VALID).success).toBe(true);
  });

  it("refuse un sujet absent de la liste", () => {
    const parsed = contactSchema.safeParse({ ...VALID, subject: "Autre chose" });

    expect(parsed.success).toBe(false);
  });

  it("accepte un envoi sans sujet", () => {
    const parsed = contactSchema.safeParse({ ...VALID, subject: "" });

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.subject).toBeUndefined();
  });

  it("refuse un message trop court", () => {
    expect(contactSchema.safeParse({ ...VALID, message: "trop" }).success).toBe(false);
  });

  it("refuse un prénom ou un nom vide", () => {
    expect(contactSchema.safeParse({ ...VALID, firstName: "  " }).success).toBe(false);
    expect(contactSchema.safeParse({ ...VALID, lastName: "" }).success).toBe(false);
  });

  /**
   * Les deux bornes additionnées, plus l'espace, doivent tenir dans les 120
   * caractères que l'API accepte pour `name` : sinon un envoi valide ici
   * serait refusé là-bas, sans message utile à afficher.
   */
  it("garde le nom recomposé dans la borne de l'API", () => {
    const parsed = contactSchema.safeParse({
      ...VALID,
      firstName: "a".repeat(59),
      lastName: "b".repeat(60),
    });

    expect(parsed.success).toBe(true);
    expect(parsed.success && toContactPayload(parsed.data).name).toHaveLength(120);
  });
});

describe("toContactPayload", () => {
  it("réunit le prénom et le nom", () => {
    const parsed = contactSchema.parse(VALID);

    expect(toContactPayload(parsed).name).toBe("Naomi Itoua");
  });

  it("laisse le message intact sans référence de commande", () => {
    const parsed = contactSchema.parse(VALID);

    expect(toContactPayload(parsed).message).toBe(VALID.message);
  });

  it("préfixe la référence de commande au message", () => {
    const parsed = contactSchema.parse({ ...VALID, orderNumber: "GB-2612-0482" });

    expect(toContactPayload(parsed).message).toBe(
      `Référence de commande : GB-2612-0482\n\n${VALID.message}`,
    );
  });

  /** Le préfixe ne doit pas pouvoir pousser le message hors des 4000 admis. */
  it("tient dans la borne de l'API avec le préfixe le plus long", () => {
    const parsed = contactSchema.parse({
      ...VALID,
      orderNumber: "G".repeat(40),
      message: "m".repeat(3900),
    });

    expect(toContactPayload(parsed).message.length).toBeLessThanOrEqual(4000);
  });
});

/*
 * Ces trois cas couvraient déjà le formulaire depuis `order.schema.test.ts`,
 * où ils n'avaient rien à faire. Ils passent par `parseFormData`, c'est-à-dire
 * par le chemin réel de la Server Action, et vérifient le message rendu à
 * l'écran — pas seulement le succès ou l'échec.
 */
describe("contactSchema, par le chemin de la Server Action", () => {
  it("accepte un envoi valide", () => {
    expect(parseFormData(contactSchema, formData(VALID)).ok).toBe(true);
  });

  it("nomme le champ fautif pour un sujet inconnu", () => {
    const result = parseFormData(
      contactSchema,
      formData({ ...VALID, subject: "Autre chose" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.subject).toBe("Sujet invalide.");
  });

  it("nomme le champ fautif pour un message trop court", () => {
    const result = parseFormData(
      contactSchema,
      formData({ ...VALID, message: "Bonjour" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.message).toMatch(/entre 10 et 3900/);
  });
});

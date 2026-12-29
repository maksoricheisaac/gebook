import { describe, expect, it } from "vitest";

import { FAQ_CATEGORIES, FAQ_ENTRIES, filterFaq } from "./faq-entries";

describe("filterFaq", () => {
  it("rend toutes les questions sans rubrique ni recherche", () => {
    expect(filterFaq("", "")).toHaveLength(FAQ_ENTRIES.length);
  });

  it("ne garde que les questions de la rubrique demandée", () => {
    const entries = filterFaq("compte", "");

    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((entry) => entry.category === "compte")).toBe(true);
  });

  it("ignore les accents et la casse", () => {
    const sansAccent = filterFaq("", "securite");
    const avecAccent = filterFaq("", "Sécurité");

    expect(sansAccent.map((entry) => entry.id)).toEqual(
      avecAccent.map((entry) => entry.id),
    );
    expect(sansAccent).toHaveLength(1);
  });

  it("cherche aussi dans la réponse, pas seulement dans la question", () => {
    // « Mobile Money » n'apparaît dans aucun intitulé.
    expect(FAQ_ENTRIES.some((entry) => entry.question.includes("Mobile Money"))).toBe(
      false,
    );

    expect(filterFaq("", "mobile money").map((entry) => entry.id)).toEqual([
      "moyens-de-paiement",
    ]);
  });

  it("combine la rubrique et la recherche", () => {
    expect(filterFaq("compte", "mobile money")).toEqual([]);
  });

  it("rend une liste vide quand rien ne correspond", () => {
    expect(filterFaq("", "xyzzy")).toEqual([]);
  });
});

describe("contenu de la FAQ", () => {
  it("range chaque question dans une rubrique existante", () => {
    const known = new Set(FAQ_CATEGORIES.map((category) => category.slug));

    for (const entry of FAQ_ENTRIES) {
      expect(known).toContain(entry.category);
    }
  });

  it("donne un identifiant unique à chaque question", () => {
    const ids = FAQ_ENTRIES.map((entry) => entry.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("laisse chaque rubrique avec au moins une question", () => {
    for (const category of FAQ_CATEGORIES) {
      expect(filterFaq(category.slug, "").length).toBeGreaterThan(0);
    }
  });
});

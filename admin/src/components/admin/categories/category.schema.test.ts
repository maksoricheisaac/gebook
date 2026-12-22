import { describe, expect, it } from "vitest";

import {
  buildCategoryTranslationsPayload,
  categorySchema,
  toCategoryFormValues,
} from "./category.schema";
import type { AdminCategory } from "@gebook/shared/domain/api-types";

describe("category.schema", () => {
  it("valide une catégorie avec nom FR et refuse un bloc EN sans nom", () => {
    expect(
      categorySchema.safeParse({
        slug: "romans",
        translations: {
          fr: { name: "Romans", description: "" },
          en: { name: "", description: "" },
        },
      }).success,
    ).toBe(true);

    expect(
      categorySchema.safeParse({
        slug: "romans",
        translations: {
          fr: { name: "Romans", description: "" },
          en: { name: "", description: "Fiction books" },
        },
      }).success,
    ).toBe(false);
  });

  it("omet le bloc en vide et nettoie les descriptions dans buildCategoryTranslationsPayload", () => {
    expect(
      buildCategoryTranslationsPayload({
        slug: "romans",
        translations: {
          fr: { name: " Romans ", description: "   " },
          en: { name: "", description: "" },
        },
      }),
    ).toEqual({
      fr: { name: "Romans", description: undefined },
    });
  });

  it("convertit une AdminCategory en valeurs de formulaire", () => {
    const category: AdminCategory = {
      id: "cat-1",
      name: "Essais",
      slug: "essais",
      status: "active",
      translations: [{ locale: "fr", name: "Essais", description: "Analyse" }],
      _count: { works: 3 },
    };

    expect(toCategoryFormValues(category)).toEqual({
      slug: "essais",
      translations: {
        fr: { name: "Essais", description: "Analyse" },
        en: { name: "", description: "" },
      },
    });
  });
});

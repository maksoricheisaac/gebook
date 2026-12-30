import { describe, expect, it } from "vitest";

import {
  buildWorkTranslationsPayload,
  statusOptionsForRole,
  toWorkFormValues,
  workSchema,
  type WorkFormValues,
} from "./work-editor.schema";
import type { AdminWork } from "@gebook/shared/domain/api-types";

const BASE_VALUES: WorkFormValues = {
  authorId: "author-1",
  categoryId: "",
  slug: "mon-roman",
  status: "draft",
  visibility: "private",
  pageCount: 120,
  translations: {
    fr: {
      title: "Mon Roman",
      subtitle: "",
      shortDescription: "",
      description: "",
    },
    en: {
      title: "",
      subtitle: "",
      shortDescription: "",
      description: "",
    },
  },
};

describe("work-editor.schema", () => {
  it("valide un formulaire français minimal et refuse un slug invalide", () => {
    expect(workSchema.safeParse(BASE_VALUES).success).toBe(true);

    const invalidSlug = workSchema.safeParse({
      ...BASE_VALUES,
      slug: "Mon Roman !",
    });
    expect(invalidSlug.success).toBe(false);
  });

  it("exige un titre anglais si un autre champ anglais est renseigné", () => {
    const partialEn = workSchema.safeParse({
      ...BASE_VALUES,
      translations: {
        ...BASE_VALUES.translations,
        en: {
          title: "",
          subtitle: "A novel",
          shortDescription: "",
          description: "",
        },
      },
    });
    expect(partialEn.success).toBe(false);
  });

  it("omet le bloc en de buildWorkTranslationsPayload lorsqu'il est vide", () => {
    expect(buildWorkTranslationsPayload(BASE_VALUES)).toEqual({
      fr: {
        title: "Mon Roman",
        subtitle: undefined,
        shortDescription: undefined,
        description: undefined,
      },
    });
  });

  it("préserve le statut courant dans statusOptionsForRole même hors portée du rôle", () => {
    expect(statusOptionsForRole("author", "published")).toEqual([
      "draft",
      "submitted",
      "published",
    ]);
    expect(statusOptionsForRole("editor", "draft")).toEqual([
      "draft",
      "submitted",
      "under_review",
    ]);
  });

  it("convertit une AdminWork en valeurs de formulaire", () => {
    const work: AdminWork = {
      id: "work-1",
      title: "Fallback FR",
      subtitle: null,
      slug: "mon-roman",
      status: "draft",
      isbn: null,
      language: "Français",
      publicationYear: null,
      edition: null,
      createdAt: "2026-12-01T10:00:00.000Z",
      publishedAt: null,
      visibility: "private",
      authorId: "author-1",
      categoryId: null,
      coverPath: null,
      pageCount: null,
      translations: [
        {
          locale: "fr",
          title: "Titre FR",
          subtitle: null,
          shortDescription: null,
          description: null,
        },
      ],
    };

    const formValues = toWorkFormValues(work);
    expect(formValues.translations.fr.title).toBe("Titre FR");
    expect(formValues.categoryId).toBe("");
    expect(formValues.pageCount).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";

import {
  authorCreateSchema,
  authorDetailSchema,
  buildAuthorTranslationsPayload,
  EMPTY_AUTHOR_CREATE,
  toAuthorDetailFormValues,
} from "./author.schema";
import type { AdminAuthor } from "@gebook/shared/domain/api-types";

describe("author.schema", () => {
  it("valide la création rapide et refuse un slug invalide", () => {
    expect(
      authorCreateSchema.safeParse({
        ...EMPTY_AUTHOR_CREATE,
        penName: "Sony Labou Tansi",
        slug: "sony-labou-tansi",
      }).success,
    ).toBe(true);

    expect(
      authorCreateSchema.safeParse({
        ...EMPTY_AUTHOR_CREATE,
        penName: "Sony",
        slug: "Sony_1",
      }).success,
    ).toBe(false);
  });

  it("omet le bloc en vide dans buildAuthorTranslationsPayload", () => {
    expect(
      buildAuthorTranslationsPayload({
        translations: {
          fr: { shortBiography: "  Écrivain  ", biography: "" },
          en: { shortBiography: "", biography: "" },
        },
      }),
    ).toEqual({
      fr: { shortBiography: "Écrivain", biography: undefined },
    });
  });

  it("convertit un AdminAuthor vers authorDetailSchema", () => {
    const author: AdminAuthor = {
      id: "a1",
      penName: "Mariama Bâ",
      slug: "mariama-ba",
      country: "Sénégal",
      city: "Dakar",
      photoPath: null,
      payoutMethod: null,
      payoutPhone: null,
      socialLinks: { facebook: "https://facebook.com/test" },
      status: "active",
      translations: [{ locale: "fr", shortBiography: "Romancière", biography: null }],
      _count: { works: 2 },
    };

    const values = toAuthorDetailFormValues(author);
    expect(authorDetailSchema.safeParse(values).success).toBe(true);
    expect(values.socialLinks.facebook).toBe("https://facebook.com/test");
    expect(values.payoutMethod).toBe("");
  });
});

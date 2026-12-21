import { describe, expect, it } from "vitest";

import { workCreateSchema } from "./work-create.schema";

describe("work-create.schema", () => {
  it("valide une création rapide complète et refuse un auteur manquant", () => {
    expect(
      workCreateSchema.safeParse({
        title: "Une si longue lettre",
        slug: "une-si-longue-lettre",
        authorId: "author-1",
        categoryId: "",
      }).success,
    ).toBe(true);

    expect(
      workCreateSchema.safeParse({
        title: "Une si longue lettre",
        slug: "une-si-longue-lettre",
        authorId: "",
      }).success,
    ).toBe(false);
  });
});

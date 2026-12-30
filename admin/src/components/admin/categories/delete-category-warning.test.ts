import { describe, expect, it } from "vitest";

import { deleteCategoryWarning } from "./delete-category-warning";

describe("deleteCategoryWarning", () => {
  it("dit qu’aucune œuvre n’est concernée", () => {
    const text = deleteCategoryWarning("Correspondance", 0);

    expect(text).toContain("Aucune œuvre n’y est rattachée.");
  });

  it("accorde le singulier", () => {
    const text = deleteCategoryWarning("Poésie", 1);

    expect(text).toContain("1 œuvre y est rattachée");
    expect(text).toContain("garde ce classement");
  });

  it("n’annonce ni effacement ni perte de classement, qui n’ont plus lieu", () => {
    const text = deleteCategoryWarning("Roman", 12);

    expect(text).not.toContain("définitive");
    expect(text).not.toContain("sans catégorie");
    expect(text).toContain("n’est pas effacée");
  });

  it("annonce le nombre exact d’œuvres concernées", () => {
    const text = deleteCategoryWarning("Correspondance", 4);

    expect(text).toContain("4 œuvres y sont rattachées");
  });

  it("ne promet aucune réattribution tant que B14 n’existe pas", () => {
    const text = deleteCategoryWarning("Roman", 84);

    expect(text).not.toContain("Déplacer");
    expect(text).not.toContain("déplac");
  });
});

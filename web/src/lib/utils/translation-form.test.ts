import { describe, expect, it } from "vitest";
import { emptyToUndefined, hasAnyValue } from "@/src/lib/utils/translation-form";

/**
 * Ces deux fonctions portent une distinction que l'API traite différemment :
 * un champ **absent** retombe sur le français, un champ **présent mais vide**
 * écrase ce repli. Les tests ci-dessous verrouillent exactement cette frontière.
 */
describe("emptyToUndefined", () => {
  it("renvoie undefined pour une chaîne vide", () => {
    expect(emptyToUndefined("")).toBeUndefined();
  });

  it("renvoie undefined pour des espaces seuls", () => {
    // C'est le cas qui compte : un champ anglais où l'on a frappé une espace
    // ne doit pas partir comme `""` et effacer le repli français.
    expect(emptyToUndefined("   ")).toBeUndefined();
    expect(emptyToUndefined("\t\n ")).toBeUndefined();
  });

  it("renvoie undefined quand la valeur est absente", () => {
    expect(emptyToUndefined(undefined)).toBeUndefined();
  });

  it("rogne les espaces autour d'une valeur réelle", () => {
    expect(emptyToUndefined("  Music Theory  ")).toBe("Music Theory");
  });

  it("laisse intacte une valeur déjà propre", () => {
    expect(emptyToUndefined("Music Theory")).toBe("Music Theory");
  });
});

describe("hasAnyValue", () => {
  it("est faux quand tous les champs sont vides, absents ou blancs", () => {
    expect(hasAnyValue({})).toBe(false);
    expect(hasAnyValue({ biography: "", shortBiography: undefined })).toBe(false);
    expect(hasAnyValue({ biography: "   " })).toBe(false);
  });

  it("est vrai dès qu'un seul champ porte une valeur", () => {
    expect(hasAnyValue({ biography: "", shortBiography: "Author" })).toBe(true);
  });

  it("est vrai quand tous les champs sont remplis", () => {
    expect(hasAnyValue({ biography: "Long", shortBiography: "Court" })).toBe(true);
  });
});

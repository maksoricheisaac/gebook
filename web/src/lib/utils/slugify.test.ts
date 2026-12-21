import { describe, expect, it } from "vitest";
import { slugify } from "@/src/lib/utils/slugify";

describe("slugify", () => {
  it("met en minuscules et relie les mots par des tirets", () => {
    expect(slugify("Theorie Musicale")).toBe("theorie-musicale");
  });

  it("retire les accents sans couper le mot", () => {
    // Le cas qui justifie la normalisation NFD : sans elle, le « é » n'étant
    // pas dans `[a-z0-9]`, on obtiendrait `th-orie-musicale`.
    expect(slugify("Théorie musicale")).toBe("theorie-musicale");
  });

  it("fusionne les séparateurs consécutifs en un seul tiret", () => {
    expect(slugify("Harmonie   &&&   pratique")).toBe("harmonie-pratique");
  });

  it("ne laisse aucun tiret en tête ni en fin", () => {
    expect(slugify("  !! Cours de musique ?? ")).toBe("cours-de-musique");
    expect(slugify("---déjà---")).toBe("deja");
  });

  it("conserve les chiffres", () => {
    expect(slugify("Volume 2 — tome 3")).toBe("volume-2-tome-3");
  });

  it("renvoie une chaîne vide quand il ne reste rien de significatif", () => {
    // Un formulaire propose le slug pendant la saisie du titre : le résultat
    // doit être vide, jamais un tiret solitaire.
    expect(slugify("")).toBe("");
    expect(slugify("!!!")).toBe("");
    expect(slugify("   ")).toBe("");
  });
});

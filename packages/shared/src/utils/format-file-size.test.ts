import { describe, expect, it } from "vitest";

import { formatFileSize } from "./format";

// `Intl` sépare les milliers par une espace insécable : même convention que
// `format.test.ts`, on compare sur une espace ordinaire.
const normalize = (value: string): string => value.replace(/\s/g, " ");

describe("formatFileSize", () => {
  it("écrit les octets tels quels sous le kilo", () => {
    expect(formatFileSize(0)).toBe("0 o");
    expect(formatFileSize(999)).toBe("999 o");
  });

  it("garde une décimale sous dix mégaoctets, aucune au-delà", () => {
    // Les deux exemples du document validé.
    expect(formatFileSize(2_400_000)).toBe("2,4 Mo");
    expect(formatFileSize(38_000_000)).toBe("38 Mo");
  });

  it("monte d'unité au bon seuil", () => {
    expect(formatFileSize(1_000)).toBe("1,0 Ko");
    expect(normalize(formatFileSize(999_999))).toBe("1 000 Ko");
    expect(formatFileSize(1_000_000)).toBe("1,0 Mo");
    expect(formatFileSize(2_500_000_000)).toBe("2,5 Go");
  });

  it("ne prétend rien sur une taille absente ou aberrante", () => {
    // `WorkFile.fileSize` est nullable : un fichier déposé avant que la
    // colonne existe n'en a pas, et inventer un chiffre serait pire que le tiret.
    expect(formatFileSize(null)).toBe("—");
    expect(formatFileSize(-1)).toBe("—");
    expect(formatFileSize(Number.NaN)).toBe("—");
  });
});

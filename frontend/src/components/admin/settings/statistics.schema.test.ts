import { describe, expect, it } from "vitest";

import { buildStatisticsQuery } from "./statistics.schema";

describe("statistics.schema", () => {
  it("construit le fragment de période avec les deux bornes", () => {
    expect(buildStatisticsQuery({ from: "2026-11-01", to: "2026-11-30" })).toBe(
      "?from=2026-11-01&to=2026-11-30",
    );
  });

  /**
   * Les bornes viennent aujourd'hui d'un sélecteur de dates, donc d'un format
   * sûr. L'encodage n'est pas pour aujourd'hui : une borne portant un `&` ou
   * un `#` non échappé produirait une plage silencieusement fausse — la
   * requête partirait, l'API répondrait, et les chiffres affichés seraient
   * ceux d'une autre période.
   */
  it("échappe ce qui couperait la chaîne de requête", () => {
    expect(buildStatisticsQuery({ from: "2026-11-01&to=2000-01-01", to: "x" })).toBe(
      "?from=2026-11-01%26to%3D2000-01-01&to=x",
    );
  });

  it("garde les deux bornes distinctes même si elles sont identiques", () => {
    // Une période d'un seul jour est légitime : les deux bornes partent quand
    // même, plutôt qu'une seule qui laisserait l'API deviner l'autre.
    expect(buildStatisticsQuery({ from: "2026-12-09", to: "2026-12-09" })).toBe(
      "?from=2026-12-09&to=2026-12-09",
    );
  });
});

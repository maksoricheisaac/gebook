import { describe, expect, it } from "vitest";

import { condensePages, pageRange, pageRangeLabel } from "./pagination";

describe("condensePages", () => {
  it("montre toutes les pages tant qu'elles tiennent", () => {
    expect(condensePages(1, 1)).toEqual([1]);
    expect(condensePages(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("condense autour de la page courante au-delà de sept", () => {
    expect(condensePages(1, 20)).toEqual([1, 2, "gap", 20]);
    expect(condensePages(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
    expect(condensePages(20, 20)).toEqual([1, "gap", 19, 20]);
  });

  /** Deux ellipses côte à côte, ou une ellipse qui cache une seule page, se voient. */
  it("n'ouvre jamais une ellipse pour une page unique", () => {
    expect(condensePages(3, 20)).toEqual([1, 2, 3, 4, "gap", 20]);
    expect(condensePages(18, 20)).toEqual([1, "gap", 17, 18, 19, 20]);
  });

  it("ne rend rien pour une liste vide", () => {
    expect(condensePages(1, 0)).toEqual([]);
  });
});

describe("pageRange", () => {
  it("donne le rang des éléments de la page", () => {
    expect(pageRange(1, 12, 24)).toEqual({ from: 1, to: 12, total: 24 });
    expect(pageRange(2, 12, 24)).toEqual({ from: 13, to: 24, total: 24 });
  });

  /** La dernière page est presque toujours incomplète. */
  it("borne la dernière page au total", () => {
    expect(pageRange(3, 12, 25)).toEqual({ from: 25, to: 25, total: 25 });
    expect(pageRange(2, 20, 24)).toEqual({ from: 21, to: 24, total: 24 });
  });

  it("ne compte rien quand il n'y a rien", () => {
    expect(pageRange(1, 20, 0)).toEqual({ from: 0, to: 0, total: 0 });
  });
});

describe("pageRangeLabel", () => {
  it("écrit la ligne du document validé", () => {
    expect(pageRangeLabel(pageRange(1, 12, 24), "Livre")).toBe("Livres 1 à 12 sur 24");
  });

  /** Une page qui contient tout n'est pas une plage : annoncer « 1 à 7 sur 7 » est du bruit. */
  it("ne découpe pas une liste qui tient sur une page", () => {
    expect(pageRangeLabel(pageRange(1, 20, 7), "Œuvre", { feminine: true })).toBe(
      "7 œuvres",
    );
  });

  it("accorde le singulier et l'absence", () => {
    expect(pageRangeLabel(pageRange(1, 20, 1), "Commande", { feminine: true })).toBe(
      "1 commande",
    );
    expect(pageRangeLabel(pageRange(1, 20, 0), "Commande", { feminine: true })).toBe(
      "Aucune commande",
    );
    expect(pageRangeLabel(pageRange(1, 20, 0), "Livre")).toBe("Aucun livre");
  });
});

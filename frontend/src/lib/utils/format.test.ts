import { describe, expect, it } from "vitest";
import {
  deliveryTypeLabel,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPrice,
  formatTypeLabel,
} from "@/src/lib/utils/format";

/**
 * `Intl` sépare les milliers par une espace insécable, dont le point de code
 * exact a changé entre versions d'ICU (U+00A0 puis U+202F). Comparer des
 * chaînes brutes rendrait ces tests dépendants de la version de Node : on
 * normalise donc toute espace en espace ordinaire avant de comparer.
 */
const normalize = (value: string): string => value.replace(/\s/g, " ");

describe("formatPrice", () => {
  it("formate une chaîne décimale venue de l'API", () => {
    // Prisma expose les `Decimal` en chaîne pour qu'aucun arrondi flottant ne
    // s'introduise avant l'affichage : c'est l'entrée nominale.
    expect(normalize(formatPrice("5000.00"))).toBe("5 000 FCFA");
  });

  it("accepte aussi un nombre", () => {
    expect(normalize(formatPrice(5000))).toBe("5 000 FCFA");
  });

  it("n'affiche aucune décimale — le franc CFA n'a pas de subdivision d'usage", () => {
    expect(normalize(formatPrice("1234.56"))).toBe("1 235 FCFA");
    expect(normalize(formatPrice("0.4"))).toBe("0 FCFA");
  });

  it("formate zéro sans retomber sur le tiret", () => {
    // `0` est falsy : un test de vérité au lieu de `Number.isFinite`
    // afficherait « — » pour un ouvrage gratuit.
    expect(normalize(formatPrice("0"))).toBe("0 FCFA");
  });

  it("renvoie un tiret pour une valeur non numérique", () => {
    expect(formatPrice("indisponible")).toBe("—");
    expect(formatPrice(Number.NaN)).toBe("—");
    expect(formatPrice(Number.POSITIVE_INFINITY)).toBe("—");
  });

  it("traite la chaîne vide comme zéro, et non comme une absence de prix", () => {
    // Comportement constaté, verrouillé ici parce qu'il surprend : `Number("")`
    // vaut `0`, qui est fini, donc le garde `Number.isFinite` ne s'applique
    // pas et un prix vide s'affiche « 0 FCFA » — soit « gratuit » plutôt que
    // « inconnu ». Sans conséquence aujourd'hui, l'API renvoyant toujours une
    // chaîne décimale pour un prix. À revoir si un prix devenait optionnel.
    expect(normalize(formatPrice(""))).toBe("0 FCFA");
  });
});

describe("formatDate", () => {
  it("écrit la date en français, en mois long", () => {
    // Date construite en heure locale : un `Date` ISO sans heure serait
    // interprété en UTC et basculerait de jour selon le fuseau de la machine.
    expect(formatDate(new Date(2024, 2, 15))).toBe("15 mars 2024");
  });

  it("accepte une chaîne ISO", () => {
    expect(formatDate("2024-03-15T12:00:00Z")).toBe("15 mars 2024");
  });

  it("renvoie un tiret pour une date illisible", () => {
    expect(formatDate("pas une date")).toBe("—");
    expect(formatDate(new Date("invalide"))).toBe("—");
  });
});

describe("formatDateTime", () => {
  it("ajoute l'heure à la date longue", () => {
    const result = formatDateTime(new Date(2024, 2, 15, 14, 30));
    expect(result).toContain("15 mars 2024");
    expect(normalize(result)).toContain("14:30");
  });

  it("renvoie un tiret pour une date illisible", () => {
    expect(formatDateTime("pas une date")).toBe("—");
  });
});

describe("formatNumber", () => {
  it("sépare les milliers", () => {
    expect(normalize(formatNumber(1248))).toBe("1 248");
    expect(normalize(formatNumber(0))).toBe("0");
  });
});

describe("libellés", () => {
  it("traduit les codes de format connus", () => {
    expect(formatTypeLabel("pdf")).toBe("Livre numérique");
    expect(formatTypeLabel("paper")).toBe("Livre imprimé");
  });

  it("traduit les modes de livraison connus", () => {
    expect(deliveryTypeLabel("digital_download")).toBe("Téléchargement immédiat");
    expect(deliveryTypeLabel("pickup")).toBe("Retrait sur place");
  });

  it("retombe sur le code brut pour une valeur inconnue", () => {
    // Un nouveau `format_type` ajouté en base ne doit pas faire disparaître
    // l'information de l'écran : on montre le code plutôt que rien.
    expect(formatTypeLabel("audiobook")).toBe("audiobook");
    expect(deliveryTypeLabel("drone")).toBe("drone");
  });
});

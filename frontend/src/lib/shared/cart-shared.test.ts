import { describe, expect, it } from "vitest";
import {
  cartItemCount,
  cartLineSubtotal,
  cartTotal,
  groupByTenant,
  type CartLine,
} from "@/src/lib/shared/cart-shared";

/**
 * Seules les fonctions pures du panier sont couvertes ici.
 * `readCartFromStorage`/`writeCartToStorage` touchent `localStorage` et
 * relèvent d'un test de composant, pas de ce niveau.
 */
function line(overrides: Partial<CartLine> = {}): CartLine {
  return {
    workFormatId: "wf-1",
    quantity: 1,
    workSlug: "theorie-musicale",
    workTitle: "Théorie musicale",
    authorName: "Auteur",
    coverPath: null,
    formatType: "pdf",
    formatLabel: null,
    deliveryType: "digital_download",
    price: "5000.00",
    tenantSlug: "mampouya",
    tenantName: "Mampouya Éditions",
    ...overrides,
  };
}

describe("cartLineSubtotal", () => {
  it("multiplie le prix décimal par la quantité", () => {
    expect(cartLineSubtotal(line({ price: "5000.00", quantity: 3 }))).toBe(15000);
  });

  it("arrondit à l'entier — le FCFA n'a pas de décimale", () => {
    expect(cartLineSubtotal(line({ price: "1234.56", quantity: 1 }))).toBe(1235);
    expect(cartLineSubtotal(line({ price: "0.5", quantity: 1 }))).toBe(1);
  });

  it("vaut zéro pour un ouvrage gratuit", () => {
    expect(cartLineSubtotal(line({ price: "0", quantity: 4 }))).toBe(0);
  });
});

describe("cartTotal", () => {
  it("vaut zéro sur un panier vide", () => {
    expect(cartTotal([])).toBe(0);
  });

  it("somme les sous-totaux de toutes les lignes", () => {
    expect(
      cartTotal([
        line({ price: "5000.00", quantity: 2 }),
        line({ workFormatId: "wf-2", price: "2500.00", quantity: 1 }),
      ]),
    ).toBe(12500);
  });
});

describe("cartItemCount", () => {
  it("compte les exemplaires, pas les lignes", () => {
    expect(
      cartItemCount([line({ quantity: 2 }), line({ workFormatId: "wf-2", quantity: 3 })]),
    ).toBe(5);
  });

  it("vaut zéro sur un panier vide", () => {
    expect(cartItemCount([])).toBe(0);
  });
});

describe("groupByTenant", () => {
  it("renvoie un tableau vide pour un panier vide", () => {
    expect(groupByTenant([])).toEqual([]);
  });

  it("regroupe les lignes d'un même tenant sans les dupliquer", () => {
    const groups = groupByTenant([
      line({ workFormatId: "wf-1" }),
      line({ workFormatId: "wf-2" }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].tenantSlug).toBe("mampouya");
    expect(groups[0].lines).toHaveLength(2);
  });

  it("conserve l'ordre de première apparition des tenants", () => {
    // Le brief décrit un panier présenté « Mampouya Éditions… Kongo Books… » :
    // l'ordre affiché suit la première ligne ajoutée, pas l'alphabet — une
    // implémentation qui trierait par slug inverserait ces deux-là.
    const groups = groupByTenant([
      line({ tenantSlug: "mampouya", tenantName: "Mampouya Éditions" }),
      line({
        workFormatId: "wf-2",
        tenantSlug: "kongo",
        tenantName: "Kongo Books",
      }),
      line({
        workFormatId: "wf-3",
        tenantSlug: "mampouya",
        tenantName: "Mampouya Éditions",
      }),
    ]);

    expect(groups.map((group) => group.tenantSlug)).toEqual(["mampouya", "kongo"]);
    expect(groups[0].lines).toHaveLength(2);
    expect(groups[1].lines).toHaveLength(1);
  });
});

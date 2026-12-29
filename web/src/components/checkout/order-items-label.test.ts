import { describe, expect, it } from "vitest";

import { orderItemsLabel } from "./order-items-label";

const item = (
  overrides: Partial<Parameters<typeof orderItemsLabel>[0][number]> = {},
) => ({
  workTitle: "Les Eaux du Kouilou",
  formatType: "pdf",
  quantity: 1,
  ...overrides,
});

describe("orderItemsLabel", () => {
  it("nomme un article comme le document validé", () => {
    expect(orderItemsLabel([item()])).toBe("Les Eaux du Kouilou, Numérique");
  });

  it("porte la quantité quand il y en a plusieurs du même format", () => {
    expect(orderItemsLabel([item({ quantity: 3 })])).toBe(
      "Les Eaux du Kouilou, Numérique (× 3)",
    );
  });

  it("énumère deux articles", () => {
    expect(
      orderItemsLabel([item(), item({ workTitle: "Sables", formatType: "paper" })]),
    ).toBe("Les Eaux du Kouilou, Numérique · Sables, Broché");
  });

  it("compte au-delà de deux plutôt que de tronquer", () => {
    expect(
      orderItemsLabel([
        item(),
        item({ workTitle: "Sables" }),
        item({ workTitle: "Profil d’absence", quantity: 2 }),
      ]),
    ).toBe("3 ouvrages, 4 articles");
  });

  it("ne prétend rien sur une commande sans article", () => {
    expect(orderItemsLabel([])).toBe("—");
  });
});

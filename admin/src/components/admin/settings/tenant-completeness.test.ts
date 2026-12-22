import { describe, expect, it } from "vitest";

import type { AdminTenantProfile as TenantProfile } from "@gebook/shared/domain/api-types";
import { tenantCompleteness } from "./tenant-completeness";

function profile(overrides: Partial<TenantProfile> = {}): TenantProfile {
  return {
    name: "Éditions du Fleuve",
    slug: "editions-du-fleuve",
    description: null,
    website: null,
    logoPath: null,
    coverPath: null,
    socialLinks: null,
    ...overrides,
  } as TenantProfile;
}

describe("tenantCompleteness", () => {
  it("ne coche rien sur une fiche vide", () => {
    const result = tenantCompleteness(profile());

    expect(result.done).toBe(0);
    expect(result.percent).toBe(0);
    expect(result.items.every((item) => !item.done)).toBe(true);
  });

  it("coche tout sur une fiche complète", () => {
    const result = tenantCompleteness(
      profile({
        description: "<p>Une maison d’édition de Brazzaville.</p>",
        website: "https://fleuve.test",
        logoPath: "tenants/logo.png",
        coverPath: "tenants/cover.jpg",
        socialLinks: { facebook: "https://facebook.test/fleuve" },
      }),
    );

    expect(result.done).toBe(result.total);
    expect(result.percent).toBe(100);
  });

  /**
   * Une chaîne d'espaces n'est pas une description : la compter ferait afficher
   * « complet » sur une fiche publique vide.
   */
  it("ne compte pas un champ rempli d’espaces", () => {
    const result = tenantCompleteness(profile({ description: "   ", website: "  " }));

    expect(result.done).toBe(0);
  });

  it("suffit d’un seul réseau social", () => {
    const result = tenantCompleteness(
      profile({ socialLinks: { x: "https://x.test/fleuve" } }),
    );

    const social = result.items.find((item) => item.label.includes("réseau social"));
    expect(social?.done).toBe(true);
  });

  it("ne compte pas un réseau social vide", () => {
    const result = tenantCompleteness(
      profile({ socialLinks: { facebook: "", instagram: "  " } }),
    );

    expect(result.done).toBe(0);
  });

  /** Chaque ligne manquante doit dire pourquoi elle compte. */
  it("accompagne chaque élément d’une raison", () => {
    const result = tenantCompleteness(profile());

    expect(result.items.every((item) => item.why.length > 0)).toBe(true);
  });
});

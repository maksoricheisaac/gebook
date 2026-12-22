import { describe, expect, it } from "vitest";

import {
  tenantSettingsSchema,
  toTenantSettingsFormValues,
} from "./tenant-settings.schema";
import type { AdminTenantProfile } from "@gebook/shared/domain/api-types";

describe("tenant-settings.schema", () => {
  it("accepte les URLs vides ou valides et refuse les URLs mal formées", () => {
    expect(
      tenantSettingsSchema.safeParse({
        name: "Éditions du Fleuve",
        description: "",
        website: "",
        socialLinks: {
          facebook: "https://facebook.com/fleuve",
          instagram: "",
          x: "",
          youtube: "",
        },
      }).success,
    ).toBe(true);

    expect(
      tenantSettingsSchema.safeParse({
        name: "Éditions du Fleuve",
        description: "",
        website: "pas-une-url",
        socialLinks: { facebook: "", instagram: "", x: "", youtube: "" },
      }).success,
    ).toBe(false);
  });

  it("mappe AdminTenantProfile vers les valeurs de formulaire", () => {
    const profile: AdminTenantProfile = {
      id: "t1",
      slug: "fleuve",
      name: "Fleuve",
      type: "publishing_house",
      description: null,
      logoPath: null,
      coverPath: null,
      website: "https://fleuve.cg",
      socialLinks: null,
      status: "active",
    };

    expect(toTenantSettingsFormValues(profile)).toEqual({
      name: "Fleuve",
      description: "",
      website: "https://fleuve.cg",
      socialLinks: { facebook: "", instagram: "", x: "", youtube: "" },
    });
  });
});

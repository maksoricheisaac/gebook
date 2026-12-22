import { z } from "zod";

import type { AdminTenantProfile as TenantProfile } from "@gebook/shared/domain/api-types";

const urlOrEmpty = (message: string) =>
  z.union([z.literal(""), z.string().trim().url(message)]);

export const tenantSettingsSchema = z.object({
  name: z.string().trim().min(2, "Le nom doit contenir au moins 2 caractères.").max(150),
  description: z.string().trim().max(20000).optional(),
  website: urlOrEmpty("Adresse du site invalide."),
  socialLinks: z.object({
    facebook: urlOrEmpty("Lien Facebook invalide."),
    instagram: urlOrEmpty("Lien Instagram invalide."),
    x: urlOrEmpty("Lien X (Twitter) invalide."),
    youtube: urlOrEmpty("Lien YouTube invalide."),
  }),
});

export type TenantSettingsFormValues = z.infer<typeof tenantSettingsSchema>;

export const EMPTY_TENANT_SETTINGS: TenantSettingsFormValues = {
  name: "",
  description: "",
  website: "",
  socialLinks: { facebook: "", instagram: "", x: "", youtube: "" },
};

export function toTenantSettingsFormValues(
  profile: TenantProfile,
): TenantSettingsFormValues {
  return {
    name: profile.name,
    description: profile.description ?? "",
    website: profile.website ?? "",
    socialLinks: {
      facebook: profile.socialLinks?.facebook ?? "",
      instagram: profile.socialLinks?.instagram ?? "",
      x: profile.socialLinks?.x ?? "",
      youtube: profile.socialLinks?.youtube ?? "",
    },
  };
}

import { z } from "zod";

import type {
  AdminAuthor as Author,
  AuthorStatus,
} from "@gebook/shared/domain/api-types";
import { emptyToUndefined, hasAnyValue } from "@gebook/shared/utils/translation-form";
import type { WorkStatus } from "@gebook/shared/domain/work-status";

export interface AuthorStats {
  total: number;
  active: number;
  noPhoto: number;
  totalWorks: number;
  avgWorksPerAuthor: number | null;
}

export interface AuthorWorkSummary {
  id: string;
  title: string;
  slug: string;
  status: WorkStatus;
}

export const AUTHOR_STATUS_LABELS: Record<AuthorStatus, string> = {
  draft: "Brouillon",
  active: "Actif",
  inactive: "Inactif",
};

export const AUTHOR_STATUS_TONES: Record<
  AuthorStatus,
  "warning" | "success" | "neutral"
> = {
  draft: "warning",
  active: "success",
  inactive: "neutral",
};

export const authorTranslationFieldsSchema = z.object({
  shortBiography: z.string().trim().max(500).optional(),
  biography: z.string().trim().optional(),
});

const authorBaseFields = {
  penName: z.string().trim().min(1, "Le nom de plume est obligatoire.").max(150),
  slug: z
    .string()
    .trim()
    .min(1, "Le slug est obligatoire.")
    .max(180)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Minuscules, chiffres et tirets uniquement."),
  country: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  status: z.enum(["draft", "active", "inactive"]),
  translations: z.object({
    fr: authorTranslationFieldsSchema,
    en: authorTranslationFieldsSchema,
  }),
};

export const authorCreateSchema = z.object(authorBaseFields);
export type AuthorCreateFormValues = z.infer<typeof authorCreateSchema>;

export const authorDetailSchema = z.object({
  ...authorBaseFields,
  payoutMethod: z.string().trim().max(100).optional(),
  payoutPhone: z.string().trim().max(30).optional(),
  socialLinks: z.object({
    facebook: z.string().trim().max(300).optional(),
    instagram: z.string().trim().max(300).optional(),
    x: z.string().trim().max(300).optional(),
    youtube: z.string().trim().max(300).optional(),
  }),
});
export type AuthorDetailFormValues = z.infer<typeof authorDetailSchema>;

export const EMPTY_AUTHOR_CREATE: AuthorCreateFormValues = {
  penName: "",
  slug: "",
  country: "",
  city: "",
  status: "draft",
  translations: {
    fr: { shortBiography: "", biography: "" },
    en: { shortBiography: "", biography: "" },
  },
};

/**
 * Ne transmet le bloc `en` que s'il contient réellement quelque chose.
 * Contrairement à l'œuvre, aucun champ auteur n'est obligatoire : `fr` part
 * toujours, même vide, un profil sans biographie étant un état légitime.
 */
export function buildAuthorTranslationsPayload(
  values: Pick<AuthorCreateFormValues, "translations">,
): {
  fr: { shortBiography?: string; biography?: string };
  en?: { shortBiography?: string; biography?: string };
} {
  const fr = values.translations.fr;
  const en = values.translations.en;
  const enHasContent = hasAnyValue({
    shortBiography: en.shortBiography,
    biography: en.biography,
  });

  return {
    fr: {
      shortBiography: emptyToUndefined(fr.shortBiography),
      biography: emptyToUndefined(fr.biography),
    },
    ...(enHasContent && {
      en: {
        shortBiography: emptyToUndefined(en.shortBiography),
        biography: emptyToUndefined(en.biography),
      },
    }),
  };
}

export function toAuthorDetailFormValues(author: Author): AuthorDetailFormValues {
  const fr = author.translations.find((t) => t.locale === "fr");
  const en = author.translations.find((t) => t.locale === "en");
  return {
    penName: author.penName,
    slug: author.slug,
    country: author.country ?? "",
    city: author.city ?? "",
    payoutMethod: author.payoutMethod ?? "",
    payoutPhone: author.payoutPhone ?? "",
    socialLinks: {
      facebook: author.socialLinks?.facebook ?? "",
      instagram: author.socialLinks?.instagram ?? "",
      x: author.socialLinks?.x ?? "",
      youtube: author.socialLinks?.youtube ?? "",
    },
    status: author.status,
    translations: {
      fr: {
        shortBiography: fr?.shortBiography ?? "",
        biography: fr?.biography ?? "",
      },
      en: {
        shortBiography: en?.shortBiography ?? "",
        biography: en?.biography ?? "",
      },
    },
  };
}

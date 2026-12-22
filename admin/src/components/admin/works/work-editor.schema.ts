import { z } from "zod";

import type { AdminWork as Work } from "@gebook/shared/domain/api-types";
import type { WorkStatus } from "@gebook/shared/domain/work-status";
import { emptyToUndefined, hasAnyValue } from "@gebook/shared/utils/translation-form";

export const workTranslationFieldsSchema = z.object({
  title: z.string().trim().max(255).optional(),
  subtitle: z.string().trim().max(255).optional(),
  shortDescription: z.string().trim().max(500).optional(),
  description: z.string().trim().optional(),
});

export const workSchema = z
  .object({
    authorId: z.string().min(1, "Choisissez un auteur."),
    categoryId: z.string().optional(),
    slug: z
      .string()
      .trim()
      .min(1, "Le slug est obligatoire.")
      .max(280)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Minuscules, chiffres et tirets uniquement."),
    status: z.enum([
      "draft",
      "submitted",
      "under_review",
      "approved",
      "published",
      "rejected",
      "inactive",
      "archived",
    ]),
    visibility: z.enum(["private", "tenant_only", "public"]),
    pageCount: z
      .number()
      .int()
      .min(1, "Doit être un nombre de pages positif.")
      .optional(),
    translations: z.object({
      fr: workTranslationFieldsSchema,
      en: workTranslationFieldsSchema,
    }),
  })
  .superRefine((values, ctx) => {
    if (!values.translations.fr.title?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Le titre est obligatoire.",
        path: ["translations", "fr", "title"],
      });
    }

    const en = values.translations.en;
    if (
      hasAnyValue({
        subtitle: en.subtitle,
        shortDescription: en.shortDescription,
        description: en.description,
      }) &&
      !en.title?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Ajoutez un titre anglais pour publier cette traduction.",
        path: ["translations", "en", "title"],
      });
    }
  });

export type WorkFormValues = z.infer<typeof workSchema>;

/**
 * Statuts proposés dans le menu, selon le rôle courant — un reflet indicatif
 * de la machine à états `assertAllowedStatus` (backend), jamais son
 * autorité : le statut déjà en base (`currentStatus`) est toujours inclus,
 * même hors de l'ensemble « atteignable » par ce rôle, pour que le menu ne
 * puisse jamais afficher une valeur différente de celle réellement
 * enregistrée.
 */
export function statusOptionsForRole(
  tier: "author" | "editor" | "unrestricted",
  currentStatus: WorkStatus,
): WorkStatus[] {
  const base: WorkStatus[] =
    tier === "author"
      ? ["draft", "submitted"]
      : tier === "editor"
        ? ["draft", "submitted", "under_review"]
        : [
            "draft",
            "submitted",
            "under_review",
            "approved",
            "published",
            "rejected",
            "inactive",
            "archived",
          ];

  return base.includes(currentStatus) ? base : [...base, currentStatus];
}

export function toWorkFormValues(work: Work): WorkFormValues {
  const fr = work.translations.find((t) => t.locale === "fr");
  const en = work.translations.find((t) => t.locale === "en");

  return {
    authorId: work.authorId,
    categoryId: work.categoryId ?? "",
    slug: work.slug,
    status: work.status,
    visibility: work.visibility,
    pageCount: work.pageCount ?? undefined,
    translations: {
      fr: {
        title: fr?.title ?? work.title,
        subtitle: fr?.subtitle ?? "",
        shortDescription: fr?.shortDescription ?? "",
        description: fr?.description ?? "",
      },
      en: {
        title: en?.title ?? "",
        subtitle: en?.subtitle ?? "",
        shortDescription: en?.shortDescription ?? "",
        description: en?.description ?? "",
      },
    },
  };
}

/**
 * Ne transmet le bloc `en` que s'il contient réellement quelque chose : un
 * bloc vide mais présent créerait une traduction anglaise vide côté API, ce
 * qui casserait le repli vers le français (règle affinée dans
 * `translation-form.ts`).
 */
export function buildWorkTranslationsPayload(values: WorkFormValues): {
  fr: {
    title: string;
    subtitle?: string;
    shortDescription?: string;
    description?: string;
  };
  en?: {
    title: string;
    subtitle?: string;
    shortDescription?: string;
    description?: string;
  };
} {
  const fr = values.translations.fr;
  const en = values.translations.en;

  const enHasContent = hasAnyValue({
    title: en.title,
    subtitle: en.subtitle,
    shortDescription: en.shortDescription,
    description: en.description,
  });

  return {
    fr: {
      title: fr.title!.trim(),
      subtitle: emptyToUndefined(fr.subtitle),
      shortDescription: emptyToUndefined(fr.shortDescription),
      description: emptyToUndefined(fr.description),
    },
    ...(enHasContent && {
      en: {
        title: en.title!.trim(),
        subtitle: emptyToUndefined(en.subtitle),
        shortDescription: emptyToUndefined(en.shortDescription),
        description: emptyToUndefined(en.description),
      },
    }),
  };
}

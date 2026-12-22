import { z } from "zod";

import type { AdminCategory as Category } from "@gebook/shared/domain/api-types";
import { emptyToUndefined, hasAnyValue } from "@gebook/shared/utils/translation-form";

export interface CategoryStats {
  total: number;
  active: number;
  inactive: number;
  totalWorks: number;
  avgWorksPerCategory: number | null;
}

export const categoryTranslationFieldsSchema = z.object({
  name: z.string().trim().max(100).optional(),
  description: z.string().trim().optional(),
});

export const categorySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1, "Le slug est obligatoire.")
      .max(120)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Minuscules, chiffres et tirets uniquement."),
    translations: z.object({
      fr: categoryTranslationFieldsSchema,
      en: categoryTranslationFieldsSchema,
    }),
  })
  .superRefine((values, ctx) => {
    if (!values.translations.fr.name?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Le nom est obligatoire.",
        path: ["translations", "fr", "name"],
      });
    }

    const en = values.translations.en;
    if (hasAnyValue({ description: en.description }) && !en.name?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Ajoutez un nom anglais pour publier cette traduction.",
        path: ["translations", "en", "name"],
      });
    }
  });

export type CategoryFormValues = z.infer<typeof categorySchema>;

export const EMPTY_CATEGORY_FORM: CategoryFormValues = {
  slug: "",
  translations: {
    fr: { name: "", description: "" },
    en: { name: "", description: "" },
  },
};

export function toCategoryFormValues(category: Category): CategoryFormValues {
  const fr = category.translations.find((t) => t.locale === "fr");
  const en = category.translations.find((t) => t.locale === "en");
  return {
    slug: category.slug,
    translations: {
      fr: {
        name: fr?.name ?? category.name,
        description: fr?.description ?? "",
      },
      en: {
        name: en?.name ?? "",
        description: en?.description ?? "",
      },
    },
  };
}

/** Ne transmet le bloc `en` que s'il contient réellement quelque chose. */
export function buildCategoryTranslationsPayload(values: CategoryFormValues): {
  fr: { name: string; description?: string };
  en?: { name: string; description?: string };
} {
  const fr = values.translations.fr;
  const en = values.translations.en;
  const enHasContent = hasAnyValue({
    name: en.name,
    description: en.description,
  });

  return {
    fr: {
      name: fr.name!.trim(),
      description: emptyToUndefined(fr.description),
    },
    ...(enHasContent && {
      en: {
        name: en.name!.trim(),
        description: emptyToUndefined(en.description),
      },
    }),
  };
}

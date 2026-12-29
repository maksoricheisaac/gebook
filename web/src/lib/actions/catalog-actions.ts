"use server";

import { z } from "zod";

import { parseInput } from "@/src/lib/actions/form-validation";
import { ApiError } from "@/src/lib/server/api";
import { fetchWork } from "@/src/lib/server/catalog";
import type { WorkFormat } from "@gebook/shared/domain/api-types";

/**
 * Formats d'une œuvre, lus depuis le catalogue public.
 *
 * Le récapitulatif d'achat (étape 1 du tunnel) permet de changer de format,
 * comme le montre le document validé. Or le panier vit en `localStorage` : il
 * ne connaît que le format déjà choisi, et la liste des autres n'existe que
 * côté API.
 *
 * Elle est donc relue ici, par une Server Action, plutôt que par un appel
 * direct du navigateur vers l'API : c'est le chemin que prend déjà tout le
 * reste du dossier `actions/`, il garde l'URL de l'API hors du navigateur et
 * n'ouvre aucune nouvelle surface CORS. Les prix affichés restent un aperçu —
 * `POST /orders` les recalcule depuis la base, règle métier n° 12.
 */

const workSlugSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, "Œuvre inconnue.")
    .max(200, "Œuvre inconnue.")
    // Même forme que les slugs produits par l'API : une valeur hors forme
    // attendue est refusée ici plutôt que concaténée dans une URL.
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Œuvre inconnue."),
});

export interface WorkFormatsResult {
  formats?: WorkFormat[];
  error?: string;
}

export async function fetchWorkFormatsAction(slug: string): Promise<WorkFormatsResult> {
  const parsed = parseInput(workSlugSchema, { slug });
  if (!parsed.ok) {
    return { error: parsed.message };
  }

  try {
    const work = await fetchWork(parsed.data.slug);
    return { formats: work.formats.filter((format) => format.isAvailable) };
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) {
      return { error: "Cette œuvre n’est plus au catalogue." };
    }
    return { error: "Les autres formats n’ont pas pu être chargés." };
  }
}

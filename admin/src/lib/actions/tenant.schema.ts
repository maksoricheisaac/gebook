import { z } from "zod";

import { boundedTextSchema, checkboxSchema } from "@/src/lib/actions/form-validation";
import { TENANT_TYPE_LABELS } from "@gebook/shared/domain/tenant-type";

/**
 * Schémas d'entrée des Server Actions d'espace (tenant).
 *
 * Rappel utile ici plus qu'ailleurs : ces schémas ne protègent **rien**.
 * L'appartenance à un espace, le droit d'en créer un, la validité d'une
 * invitation restent tranchés côté API, sous RLS. Un `tenantId` bien formé
 * n'est pas un `tenantId` dont on est membre.
 */

/**
 * Les types d'espace reconnus, dérivés de la table des libellés plutôt que
 * réécrits : une liste recopiée ici accepterait un type que le formulaire ne
 * propose pas, ou refuserait un type ajouté là-bas.
 */
const TENANT_TYPES = Object.keys(TENANT_TYPE_LABELS) as [string, ...string[]];

export const createTenantSchema = z.object({
  name: boundedTextSchema(2, 150, "Le nom doit contenir entre 2 et 150 caractères."),

  /**
   * Le slug devient une partie d'URL publique. Même motif que l'API, aux
   * mêmes bornes : minuscules, chiffres et tirets simples.
   */
  slug: z
    .string("Le slug ne peut contenir que des minuscules, chiffres et tirets.")
    .trim()
    .max(120, "Le slug ne peut pas dépasser 120 caractères.")
    .refine((value) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value), {
      message: "Le slug ne peut contenir que des minuscules, chiffres et tirets.",
    }),

  type: z.enum(TENANT_TYPES, { message: "Type d’espace invalide." }),

  /**
   * Texte riche, borne large. Il n'est **pas** nettoyé ici : l'API le passe par
   * `sanitizeRichText()`, et un nettoyage côté frontend laisserait croire que
   * la question est réglée alors que l'API reste le seul passage obligé.
   */
  description: z
    .string()
    .max(20000, "La description est trop longue.")
    .transform((value) => (value.trim() === "" ? undefined : value))
    .optional(),

  acceptTerms: checkboxSchema("Vous devez accepter les conditions de distribution."),
});

/**
 * Identifiant d'espace reçu en argument d'un composant client
 * (`setActiveTenantAction`, `acceptInvitationAction`).
 *
 * Il part dans une URL d'API : en vérifier la forme empêche qu'une valeur
 * forgée aille se concaténer dans un chemin. Cela ne dit rien du droit d'y
 * accéder — l'API le revalide intégralement.
 */
export const tenantIdSchema = z
  .string("Espace introuvable.")
  .trim()
  .uuid("Espace introuvable.");

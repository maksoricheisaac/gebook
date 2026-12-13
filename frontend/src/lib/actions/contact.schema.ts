import { z } from "zod";

import { boundedTextSchema, emailSchema } from "@/src/lib/actions/form-validation";

/**
 * Sujets proposés par le formulaire de contact.
 *
 * Exportés depuis ce fichier plutôt que recopiés dans le composant : l'API les
 * valide un par un (`CreateContactMessageDto.subject`, `@IsIn`), et une
 * troisième copie de cette liste finirait par en contredire une autre.
 */
export const CONTACT_SUBJECTS = [
  "Question générale",
  "Aide avec une commande",
  "Proposition éditoriale",
  "Autre demande",
] as const;

/**
 * Schéma du formulaire de contact public.
 *
 * Formulaire ouvert à tous, sans session : son `FormData` arrive par le réseau
 * et peut être forgé. Les bornes reprennent celles du DTO côté API, qui reste
 * seule à décider si le message est accepté (anti-spam, limitation de débit).
 */
export const contactSchema = z.object({
  name: boundedTextSchema(2, 120, "Le nom doit compter entre 2 et 120 caractères."),
  email: emailSchema,

  /**
   * Facultatif : la liste déroulante propose une valeur par défaut, mais un
   * envoi sans sujet reste recevable — c'est l'API qui l'a décidé.
   */
  subject: z
    .string()
    .trim()
    .transform((value) => (value === "" ? undefined : value))
    .optional()
    .refine(
      (value) =>
        value === undefined || (CONTACT_SUBJECTS as readonly string[]).includes(value),
      { message: "Sujet invalide." },
    ),

  message: boundedTextSchema(
    10,
    4000,
    "Le message doit compter entre 10 et 4000 caractères.",
  ),
});

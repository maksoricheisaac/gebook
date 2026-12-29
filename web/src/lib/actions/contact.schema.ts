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
 *
 * Le document validé sépare « Prénom » et « Nom », là où l'API n'a qu'un champ
 * `name`. Les deux sont donc saisis séparément puis recomposés ici, chacun
 * borné assez court pour que leur somme tienne dans les 120 caractères admis.
 */
export const contactSchema = z.object({
  firstName: boundedTextSchema(1, 59, "Le prénom doit compter entre 1 et 59 caractères."),
  lastName: boundedTextSchema(1, 60, "Le nom doit compter entre 1 et 60 caractères."),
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

  /**
   * Référence de commande, facultative.
   *
   * L'API n'a pas de champ pour elle : `CreateContactMessageDto` porte un nom,
   * une adresse, un sujet et un message, rien d'autre. Plutôt que d'inventer
   * un champ ou de supprimer celui du document validé, la référence est
   * ajoutée en tête du message — ce que le formulaire annonce explicitement.
   * Elle arrive donc bien dans la boîte du support, sans contrat d'API modifié
   * au passage.
   */
  orderNumber: z
    .string()
    .trim()
    .max(40, "La référence de commande est trop longue.")
    .optional()
    .transform((value) => (value === "" ? undefined : value)),

  message: boundedTextSchema(
    10,
    3900,
    "Le message doit compter entre 10 et 3900 caractères.",
  ),
});

export type ContactFormValues = z.infer<typeof contactSchema>;

/** Charge utile réellement envoyée à `POST /contact`. */
export interface ContactPayload {
  name: string;
  email: string;
  subject?: string;
  message: string;
}

/**
 * Recompose la charge utile attendue par l'API à partir des champs du
 * formulaire : prénom et nom réunis, référence de commande préfixée au message
 * quand elle est renseignée.
 */
export function toContactPayload(values: ContactFormValues): ContactPayload {
  const message = values.orderNumber
    ? `Référence de commande : ${values.orderNumber}\n\n${values.message}`
    : values.message;

  return {
    name: `${values.firstName} ${values.lastName}`,
    email: values.email,
    subject: values.subject,
    message,
  };
}

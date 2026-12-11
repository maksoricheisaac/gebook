import { z } from "zod";

/**
 * Validation des entrées de Server Action, partagée par tous les schémas
 * `*.schema.ts` du dossier `actions/`.
 *
 * Une Server Action est un **point d'entrée public** : son `FormData` arrive
 * par le réseau et peut être forgé, quoi qu'affiche le formulaire. Les
 * `typeof value === "string"` qui tenaient ce rôle ne disaient ni ce qui était
 * attendu, ni pourquoi un envoi était refusé.
 *
 * Ce que cette validation fait, et ne fait pas :
 *
 * - elle rejette ce qui ne peut pas être une demande valide et rend un message
 *   par champ, affichable à côté du champ fautif ;
 * - elle ne **remplace jamais** la validation de l'API. Montants, droits
 *   d'accès, existence des ressources restent décidés côté serveur NestJS, seul
 *   à pouvoir les trancher. Dupliquer ces règles ici créerait deux vérités qui
 *   dériveraient.
 *
 * Autrement dit : elle évite un aller-retour réseau inutile et donne un message
 * utile, elle ne garde pas la porte.
 */

/** Clé réservée aux erreurs qui ne visent aucun champ en particulier. */
export const FORM_LEVEL_ERROR = "_form";

/**
 * Valide un `FormData` et ramène les erreurs zod à **un** message par champ :
 * un `<Field>` n'en affiche qu'un, et empiler les messages sur un même champ ne
 * fait que repousser le bouton d'envoi hors de l'écran.
 */
export function parseFormData<T extends z.ZodType>(
  schema: T,
  formData: FormData,
): { ok: true; data: z.infer<T> } | { ok: false; fieldErrors: Record<string, string> } {
  const result = schema.safeParse(Object.fromEntries(formData));

  if (result.success) {
    return { ok: true, data: result.data as z.infer<T> };
  }

  const flattened = z.flattenError(result.error);
  const fieldErrors: Record<string, string> = {};

  for (const [field, messages] of Object.entries(flattened.fieldErrors)) {
    const first = (messages as string[] | undefined)?.[0];
    if (first) fieldErrors[field] = first;
  }

  // Une erreur portant sur l'objet entier (et non sur un champ) ne doit pas
  // disparaître faute de case où l'afficher.
  if (Object.keys(fieldErrors).length === 0) {
    fieldErrors[FORM_LEVEL_ERROR] =
      flattened.formErrors[0] ?? "Les informations envoyées sont invalides.";
  }

  return { ok: false, fieldErrors };
}

/** Numéros saisis librement : « +242 06 123 45 67 », « 00242-06… ». */
const PHONE_SEPARATORS = /[\s.\-()]/g;

/**
 * Normalise comme le fait `normalizePhoneDigits()` côté API : chiffres seuls,
 * sans « + » ni « 00 ». Ne devine jamais un indicatif absent — un numéro local
 * reste local et sera refusé par le prestataire, pas complété en silence.
 */
export function normalizePhoneDigits(raw: string): string {
  const compact = raw.replace(PHONE_SEPARATORS, "");
  const withoutPlus = compact.startsWith("+") ? compact.slice(1) : compact;
  return withoutPlus.startsWith("00") ? withoutPlus.slice(2) : withoutPlus;
}

/** Numéro de commande : même borne que `InitializePaymentDto` côté API. */
export const orderNumberSchema = z
  .string("Commande introuvable.")
  .trim()
  .min(1, "Commande introuvable.")
  .max(50, "Commande introuvable.");

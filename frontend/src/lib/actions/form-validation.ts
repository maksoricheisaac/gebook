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

/**
 * Traduit les erreurs de `parseFormData()` vers la forme que portent les états
 * de formulaire alimentés par l'API (`Record<string, string[]>`).
 *
 * Ces états existaient avant cette validation : `registerAction`,
 * `createTenantAction`, `submitContactAction`… recopient les `errors` renvoyés
 * par NestJS, un tableau de messages par champ. Les composants lisent donc
 * `fieldErrors?.email?.[0]`. Convertir ici évite de toucher onze formulaires
 * pour deux formes d'erreurs qui disent la même chose — et surtout, une erreur
 * de saisie s'affiche au même endroit qu'elle vienne d'ici ou de l'API.
 *
 * L'erreur sans champ (`_form`) ressort séparément : elle n'a pas de case où
 * s'afficher et doit alimenter `error`, affiché en tête de formulaire.
 */
export function toApiFieldErrors(fieldErrors: Record<string, string>): {
  error?: string;
  fieldErrors?: Record<string, string[]>;
} {
  const { [FORM_LEVEL_ERROR]: formError, ...rest } = fieldErrors;
  const mapped = Object.fromEntries(
    Object.entries(rest).map(([field, message]) => [field, [message]]),
  );

  return {
    ...(formError ? { error: formError } : {}),
    ...(Object.keys(mapped).length > 0 ? { fieldErrors: mapped } : {}),
  };
}

/**
 * Valide une valeur qui n'est pas un `FormData`.
 *
 * Toutes les Server Actions ne reçoivent pas un formulaire : certaines sont
 * appelées depuis un composant client avec des arguments (`setActiveTenantAction`,
 * `checkoutCartAction`…). Ces arguments arrivent eux aussi **par le réseau** et
 * sont tout aussi falsifiables qu'un `FormData` : un identifiant d'espace ou un
 * panier forgé est envoyé exactement de la même façon.
 *
 * Rend un seul message, puisque ces actions n'ont pas de champ où afficher une
 * erreur par champ.
 */
export function parseInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
): { ok: true; data: z.infer<T> } | { ok: false; message: string } {
  const result = schema.safeParse(input);

  if (result.success) {
    return { ok: true, data: result.data as z.infer<T> };
  }

  const flattened = z.flattenError(result.error);
  const firstField = Object.values(flattened.fieldErrors)
    .flatMap((messages) => (messages as string[] | undefined) ?? [])
    .at(0);

  return {
    ok: false,
    message:
      firstField ??
      flattened.formErrors[0] ??
      "Les informations envoyées sont invalides.",
  };
}

/**
 * Case à cocher d'un formulaire HTML : « on » quand elle est cochée, absente
 * sinon. Rendue en booléen pour l'API, qui attend `true`.
 */
export function checkboxSchema(message: string) {
  return z.literal("on", { message }).transform(() => true as const);
}

/** Adresse e-mail, normalisée comme le fait l'API (minuscules, sans espaces). */
export const emailSchema = z
  .string("Saisissez une adresse e-mail valide.")
  .trim()
  .toLowerCase()
  .pipe(z.email("Saisissez une adresse e-mail valide."));

/**
 * Texte obligatoire borné, avec le même message que l'API.
 *
 * Les bornes reprises ici sont celles des DTO NestJS. Elles ne les
 * **remplacent** pas : l'API revalide tout. Les reprendre évite un aller-retour
 * réseau pour une faute visible à l'œil nu, rien de plus.
 */
export function boundedTextSchema(
  min: number,
  max: number,
  message: string,
): z.ZodType<string> {
  return z.string(message).trim().min(min, message).max(max, message);
}

/**
 * Texte facultatif : vide vaut absent, jamais chaîne vide.
 *
 * Envoyer `""` à l'API n'est pas la même chose que ne rien envoyer — un nom de
 * famille vide ferait échouer une validation qui accepte son absence.
 */
export function optionalTextSchema(
  max: number,
  message: string,
): z.ZodType<string | undefined> {
  return z
    .string(message)
    .trim()
    .max(max, message)
    .transform((value) => (value === "" ? undefined : value))
    .optional();
}

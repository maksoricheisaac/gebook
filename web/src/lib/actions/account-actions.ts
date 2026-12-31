"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { apiBaseUrl } from "@/src/lib/server/api";
import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";
import { parseFormData, toApiFieldErrors } from "@/src/lib/actions/form-validation";
import {
  changePasswordSchema,
  updateProfileSchema,
} from "@/src/lib/actions/account.schema";

/**
 * Compte du lecteur en Server Actions, pour la même raison que le paiement dans
 * `payment-actions.ts` : le cookie de session vit sur l'origine du frontend, et
 * un appel direct du navigateur vers l'API ne le porterait pas.
 *
 * Aucune règle n'est reproduite ici : l'unicité de l'adresse, la validité du
 * mot de passe actuel et la révocation des autres sessions appartiennent à
 * `AuthService`, seul à pouvoir les trancher.
 */

export interface AccountFormState {
  /** Erreur globale : refus de l'API, session expirée, panne réseau. */
  error?: string;
  fieldErrors?: Record<string, string[]>;
  /** Vrai après un enregistrement réussi — « Modifications enregistrées ». */
  saved?: boolean;
}

async function sendToApi(
  path: string,
  method: "PATCH" | "POST",
  body: unknown,
): Promise<{ ok: true } | { ok: false; state: AccountFormState }> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return {
      ok: false,
      state: { error: "Votre session a expiré. Veuillez vous reconnecter." },
    };
  }

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
    },
    body: JSON.stringify(body),
  });

  if (response.ok) {
    return { ok: true };
  }

  const payload = (await response.json().catch(() => null)) as {
    message?: string;
    errors?: Record<string, string[]>;
  } | null;

  return {
    ok: false,
    state: {
      error: payload?.message ?? "La modification n’a pas pu être enregistrée.",
      ...(payload?.errors ? { fieldErrors: payload.errors } : {}),
    },
  };
}

/**
 * Enregistre les informations personnelles (`PATCH /auth/me`).
 *
 * L'adresse e-mail part dans le même envoi, parce que l'API n'a qu'une route et
 * qu'elle l'exige. Le document validé promet, lui, un lien de confirmation
 * envoyé à la nouvelle adresse « avant tout changement » : ce n'est **pas** ce
 * que fait `AuthService.updateProfile()`, qui remplace l'adresse immédiatement
 * sans redemander de vérification. L'écran dit donc ce qui se passe réellement,
 * et la confirmation par lien est ouverte comme tâche backend (B8) plutôt que
 * promise ici.
 */
export async function updateProfileAction(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const parsed = parseFormData(updateProfileSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const result = await sendToApi("/auth/me", "PATCH", parsed.data);
  if (!result.ok) {
    return result.state;
  }

  // Le nom affiché vit dans la coquille de l'espace et dans l'en-tête du site :
  // sans cette invalidation, il resterait l'ancien jusqu'au prochain cycle.
  revalidatePath("/my-account/profile");
  revalidatePath("/my-account");
  return { saved: true };
}

/**
 * Change le mot de passe (`POST /auth/me/password`).
 *
 * Toutes les autres sessions du compte sont fermées par l'API — la session
 * courante survit. L'écran le dit avant l'envoi, parce que c'est une
 * conséquence que le lecteur doit connaître, pas une surprise.
 */
export async function changePasswordAction(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const parsed = parseFormData(changePasswordSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const result = await sendToApi("/auth/me/password", "POST", parsed.data);
  if (!result.ok) {
    return result.state;
  }

  return { saved: true };
}

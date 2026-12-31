"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { apiBaseUrl } from "@/src/lib/server/api";
import { resolveDestination } from "@/src/lib/server/auth";
import { safeRedirectPath } from "@gebook/shared/domain/auth-shared";
import {
  API_PENDING_LOGIN_COOKIE_NAME,
  API_SESSION_COOKIE_NAME,
  PENDING_LOGIN_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/src/lib/shared/session-cookie";
import {
  emailArgumentSchema,
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyLoginOtpSchema,
  verifyRecoveryCodeSchema,
  verifyTotpSchema,
} from "@/src/lib/actions/auth.schema";
import {
  parseFormData,
  parseInput,
  toApiFieldErrors,
} from "@/src/lib/actions/form-validation";

export interface AuthFormState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

interface AuthUserPayload {
  roles: string[];
}

type AuthOutcome =
  | { status: "ok"; user: AuthUserPayload }
  | { status: "verification_required"; email: string }
  | { status: "otp_required"; email: string }
  | { status: "totp_required" }
  | { formState: AuthFormState };

/**
 * Recopie un cookie posé par l'API en cookie de première partie — voir le
 * commentaire de `proxyAuthRequest` ci-dessous pour le pourquoi de cette
 * indirection. Rendu générique depuis l'introduction du second facteur : le
 * jeton de l'étape intermédiaire (`gebook_pending_login`) suit exactement le
 * même chemin que la session, et n'a pas plus de raison d'être lisible par du
 * JavaScript.
 */
async function copyCookie(
  response: Response,
  apiName: string,
  localName: string,
  sameSite: "lax" | "strict",
): Promise<void> {
  const raw = response.headers
    .getSetCookie()
    .find((value) => value.startsWith(`${apiName}=`));

  if (!raw) {
    return;
  }

  const token = raw.split(";")[0]?.split("=")[1];
  const expiresMatch = /Expires=([^;]+)/i.exec(raw);

  if (token) {
    (await cookies()).set(localName, token, {
      httpOnly: true,
      sameSite,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresMatch?.[1] ? new Date(expiresMatch[1]) : undefined,
    });
  }
}

async function applySessionCookie(response: Response): Promise<void> {
  await copyCookie(response, API_SESSION_COOKIE_NAME, SESSION_COOKIE_NAME, "lax");
  // Une session vient d'être ouverte : l'étape intermédiaire n'a plus d'objet.
  // L'API l'efface de son côté ; on en fait autant sur le cookie de première
  // partie, que son `clearCookie` ne touche pas.
  (await cookies()).delete(PENDING_LOGIN_COOKIE_NAME);
}

/**
 * Connexion, inscription et déconnexion passent par une Server Action plutôt que par
 * un appel direct du navigateur à l'API (audit §32).
 *
 * En production, le frontend et l'API vivent sur des origines différentes : un cookie
 * posé directement par l'API y serait un cookie tiers, exposé aux restrictions de plus
 * en plus strictes des navigateurs. Passer par le serveur Next.js fait du cookie un
 * cookie de première partie du point de vue du visiteur — l'API ne voit qu'un appel
 * serveur à serveur, jamais le navigateur.
 *
 * `/auth/register` et `/auth/login` renvoient désormais un troisième état, distinct
 * d'une erreur : l'adresse e-mail reste à confirmer, aucune session n'est créée
 * (brief « vérification d'e-mail obligatoire »).
 */
export async function proxyAuthRequest(
  path: string,
  body: unknown,
): Promise<AuthOutcome> {
  // Next.js exige déjà cet en-tête sur toute Server Action : le réutiliser ici évite
  // d'inventer une nouvelle variable d'environnement pour la même information.
  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => null)) as
    | { status: "ok"; user: AuthUserPayload }
    | { status: "verification_required"; email: string }
    | { status: "otp_required"; email: string }
    | { status: "totp_required" }
    | { message?: string; errors?: Record<string, string[]> }
    | null;

  if (!response.ok) {
    const record = (payload ?? {}) as {
      message?: string;
      errors?: Record<string, string[]>;
    };
    return {
      formState: {
        error: record.message ?? "Une erreur est survenue. Veuillez réessayer.",
        fieldErrors: record.errors,
      },
    };
  }

  if (payload && "status" in payload && payload.status === "verification_required") {
    return { status: "verification_required", email: payload.email };
  }

  if (payload && "status" in payload && payload.status === "otp_required") {
    return { status: "otp_required", email: payload.email };
  }

  if (payload && "status" in payload && payload.status === "totp_required") {
    // Le jeton de l'étape intermédiaire n'est pas dans le corps : il arrive en
    // cookie `httpOnly`, qu'on recopie en première partie comme la session.
    // `sameSite: strict` est celui que pose l'API — ce cookie ne sert jamais à
    // afficher une page atteinte depuis un lien externe.
    await copyCookie(
      response,
      API_PENDING_LOGIN_COOKIE_NAME,
      PENDING_LOGIN_COOKIE_NAME,
      "strict",
    );
    return { status: "totp_required" };
  }

  await applySessionCookie(response);

  return { status: "ok", user: (payload as { user: AuthUserPayload }).user };
}

function redirectFrom(formData: FormData): string | undefined {
  return safeRedirectPath(formData.get("redirect"));
}

export async function registerAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = parseFormData(registerSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const result = await proxyAuthRequest("/auth/register", parsed.data);

  if ("formState" in result) {
    return result.formState;
  }

  if (result.status === "verification_required" || result.status === "otp_required") {
    redirect(`/verify-email?email=${encodeURIComponent(result.email)}`);
  }

  // Une inscription publique crée un lecteur sans second facteur : `register`
  // ne peut donc pas renvoyer `totp_required`. Le cas est traité tout de même,
  // plutôt que laissé à un `result.user` qui n'existerait pas.
  if (result.status === "totp_required") {
    redirect(totpPath(redirectFrom(formData)));
  }

  redirect(redirectFrom(formData) ?? (await resolveDestination()));
}

/** Page de saisie du code TOTP, en conservant la destination demandée. */
function totpPath(redirectTo: string | undefined): string {
  return `/login/totp${redirectTo ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`;
}

export async function loginAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = parseFormData(loginSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const result = await proxyAuthRequest("/auth/login", parsed.data);

  if ("formState" in result) {
    return result.formState;
  }

  if (result.status === "verification_required") {
    redirect(`/verify-email?email=${encodeURIComponent(result.email)}`);
  }

  if (result.status === "otp_required") {
    const redirectTo = redirectFrom(formData);
    redirect(
      `/login/code?email=${encodeURIComponent(result.email)}` +
        (redirectTo ? `&redirect=${encodeURIComponent(redirectTo)}` : ""),
    );
  }

  // Compte protégé par TOTP : aucune adresse n'est transmise dans l'URL,
  // contrairement au code e-mail. Elle n'y servirait à rien — le compte est
  // identifié par le cookie de l'étape intermédiaire — et une adresse dans une
  // barre d'adresse se retrouve dans l'historique et les journaux de serveur.
  if (result.status === "totp_required") {
    redirect(totpPath(redirectFrom(formData)));
  }

  redirect(redirectFrom(formData) ?? (await resolveDestination()));
}

/**
 * Consomme le jeton du lien reçu par e-mail : vérifie l'adresse et connecte
 * directement (brief « un clic sur le lien envoyé par e-mail vaut connexion »).
 *
 * Même forme que `registerAction`/`loginAction` (état de formulaire en cas
 * d'échec, `redirect()` en cas de succès) : la page `/verify-email` soumet
 * un formulaire caché automatiquement au chargement plutôt que d'appeler ceci
 * directement, pour que la résolution de destination (rôles, tenant actif)
 * reste côté serveur, exactement comme après une connexion normale.
 */
export async function verifyEmailAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = parseFormData(verifyEmailSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}/auth/verify-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(parsed.data),
  });

  const payload = (await response.json().catch(() => null)) as
    (AuthUserPayload & Record<string, unknown>) | { message?: string } | null;

  if (!response.ok) {
    const record = (payload ?? {}) as { message?: string };
    return {
      error: record.message ?? "Ce lien de vérification est invalide ou a expiré.",
    };
  }

  await applySessionCookie(response);

  redirect(await resolveDestination());
}

/**
 * Renvoi manuel du lien de vérification, depuis la page « vérifiez votre boîte
 * mail ». Toujours silencieux côté API (204, que le compte existe ou non) —
 * voir `AuthService.resendVerification()` côté backend.
 */
export async function resendVerificationAction(email: string): Promise<void> {
  // Même silence qu'en cas d'adresse inconnue : une adresse mal formée n'a pas
  // à produire un message distinct, qui dirait au passage ce que l'API accepte.
  const parsed = parseInput(emailArgumentSchema, email);
  if (!parsed.ok) {
    return;
  }

  const origin = (await headers()).get("origin") ?? "";

  await fetch(`${apiBaseUrl()}/auth/verify-email/resend`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ email: parsed.data }),
  }).catch(() => undefined);
}

/**
 * Termine une connexion en attente de code (`loginAction` → `/login/code`) :
 * seule cette action ouvre réellement une session après une connexion par mot
 * de passe (audit pré-production).
 */
export async function verifyLoginOtpAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = parseFormData(verifyLoginOtpSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}/auth/login/otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(parsed.data),
  });

  const payload = (await response.json().catch(() => null)) as
    (AuthUserPayload & Record<string, unknown>) | { message?: string } | null;

  if (!response.ok) {
    const record = (payload ?? {}) as { message?: string };
    return { error: record.message ?? "Code invalide ou expiré." };
  }

  await applySessionCookie(response);

  redirect(redirectFrom(formData) ?? (await resolveDestination()));
}

/**
 * Renvoi manuel du code de connexion, depuis la page « saisissez votre code ».
 * Toujours silencieux côté API (204, que le compte existe ou non) — voir
 * `AuthService.resendLoginOtp()` côté backend.
 */
export async function resendLoginOtpAction(email: string): Promise<void> {
  const parsed = parseInput(emailArgumentSchema, email);
  if (!parsed.ok) {
    return;
  }

  const origin = (await headers()).get("origin") ?? "";

  await fetch(`${apiBaseUrl()}/auth/login/otp/resend`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ email: parsed.data }),
  }).catch(() => undefined);
}

/**
 * Termine une connexion protégée par TOTP (`loginAction` →
 * `/login/totp`) : avec `verifyRecoveryCodeAction`, l'une des deux seules
 * actions qui ouvrent une session pour un compte protégé.
 *
 * Aucune adresse e-mail n'est transmise : le compte est identifié côté API par
 * le cookie de l'étape intermédiaire, que l'on retransmet explicitement —
 * un Server Component ne reçoit aucun cookie automatiquement, exactement comme
 * dans `getCurrentUser()`.
 */
export async function verifyTotpAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = parseFormData(verifyTotpSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  return completeSecondFactor("/auth/login/totp", formData, parsed.data);
}

/**
 * Termine une connexion avec un code de récupération, pour qui n'a plus son
 * application d'authentification.
 */
export async function verifyRecoveryCodeAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = parseFormData(verifyRecoveryCodeSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  return completeSecondFactor("/auth/login/recovery-code", formData, parsed.data);
}

/** Tronc commun des deux actions ci-dessus. */
async function completeSecondFactor(
  path: string,
  formData: FormData,
  body: Record<string, unknown>,
): Promise<AuthFormState> {
  const cookieStore = await cookies();
  const pendingToken = cookieStore.get(PENDING_LOGIN_COOKIE_NAME)?.value;
  const origin = (await headers()).get("origin") ?? "";

  // Sans jeton d'étape intermédiaire, inutile d'appeler l'API : la personne a
  // ouvert cette page directement, ou son étape a expiré il y a longtemps.
  if (!pendingToken) {
    redirect("/login");
  }

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      cookie: `${API_PENDING_LOGIN_COOKIE_NAME}=${pendingToken}`,
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => null)) as
    (AuthUserPayload & Record<string, unknown>) | { message?: string } | null;

  if (!response.ok) {
    const record = (payload ?? {}) as { message?: string };
    // 401 sur cette route recouvre deux situations : code faux (on reste sur
    // la page, l'étape intermédiaire est toujours valable) et étape expirée (il
    // faut repartir du mot de passe). L'API ne les distingue pas
    // volontairement ; le cookie, lui, suffit à trancher côté serveur.
    return { error: record.message ?? "Code invalide ou expiré." };
  }

  await applySessionCookie(response);

  return redirect(redirectFrom(formData) ?? (await resolveDestination()));
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const origin = (await headers()).get("origin") ?? "";

  if (token) {
    await fetch(`${apiBaseUrl()}/auth/logout`, {
      method: "POST",
      headers: {
        Origin: origin,
        cookie: `${API_SESSION_COOKIE_NAME}=${token}`,
      },
      // La déconnexion doit rester silencieuse même si l'API est momentanément
      // injoignable : le cookie local est de toute façon effacé juste après.
    }).catch(() => undefined);
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
  redirect("/");
}

/**
 * État des deux formulaires de réinitialisation.
 *
 * `sentAt` plutôt qu'un booléen, comme `ContactFormState` : deux demandes
 * d'affilée doivent toutes deux produire une confirmation visible côté client,
 * qui ne réagit qu'à un changement de valeur.
 */
export interface PasswordResetFormState extends AuthFormState {
  sentAt?: number;
}

/**
 * Demande d'un lien de réinitialisation.
 *
 * Répond **toujours** la même chose, succès ou non : l'API ne dit pas si le
 * compte existe (route sans mot de passe, voir
 * `AuthService.requestPasswordReset()`), et un message différent ici
 * reconstituerait exactement ce qu'elle refuse de dire. Même une panne réseau
 * renvoie la confirmation : dire « adresse inconnue » faute de réponse serait
 * faux, et dire « erreur » inviterait à réessayer pour voir.
 */
export async function requestPasswordResetAction(
  _previous: PasswordResetFormState,
  formData: FormData,
): Promise<PasswordResetFormState> {
  const parsed = parseFormData(requestPasswordResetSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const origin = (await headers()).get("origin") ?? "";

  await fetch(`${apiBaseUrl()}/auth/password/forgot`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(parsed.data),
  }).catch(() => undefined);

  return { sentAt: Date.now() };
}

/**
 * Choix du nouveau mot de passe depuis le lien reçu par e-mail.
 *
 * Ne connecte pas : l'API n'ouvre volontairement aucune session ici (le lien
 * prouve la possession de la boîte mail, pas le second facteur). La page
 * renvoie donc vers la connexion, avec ses exigences habituelles.
 */
export async function resetPasswordAction(
  _previous: PasswordResetFormState,
  formData: FormData,
): Promise<PasswordResetFormState> {
  const parsed = parseFormData(resetPasswordSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}/auth/password/reset`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(parsed.data),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      message?: string;
      errors?: Record<string, string[]>;
    } | null;

    return {
      error: payload?.message ?? "Ce lien est invalide ou a expiré.",
      fieldErrors: payload?.errors,
    };
  }

  redirect("/login?password=changed");
}

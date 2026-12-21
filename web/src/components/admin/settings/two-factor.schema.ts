import { z } from "zod";

/**
 * Schémas de la section « Sécurité du compte ».
 *
 * Les formats reproduisent ceux des DTO côté API (`ConfirmTwoFactorDto`,
 * `DisableTwoFactorDto`, `VerifyRecoveryCodeDto`) : la validation côté
 * navigateur évite un aller-retour pour une faute de frappe évidente, elle ne
 * remplace jamais celle du serveur — qui reste la seule à faire autorité.
 */

/** État renvoyé par `GET /auth/me/2fa`. Aucun secret n'y figure, par construction. */
export interface TwoFactorStatus {
  enabled: boolean;
  confirmedAt: string | null;
  /** Le rôle impose-t-il la 2FA ? Vrai même une fois la protection active. */
  mandatory: boolean;
  /** L'obligation est-elle encore à satisfaire ? C'est elle qui bloque l'accès. */
  required: boolean;
  recoveryCodes: { total: number; remaining: number };
}

/** Réponse de `POST /auth/me/2fa` — valable le temps de l'enrôlement seulement. */
export interface TwoFactorEnrollment {
  qrCodeDataUrl: string;
  manualEntryKey: string;
}

export interface RecoveryCodesPayload {
  recoveryCodes: string[];
}

/** Six chiffres, espaces de présentation retirés avant validation. */
const TOTP_CODE = z
  .string()
  .transform((value) => value.replace(/\s+/g, ""))
  .refine((value) => /^\d{6}$/.test(value), {
    message: "Le code doit contenir 6 chiffres.",
  });

export const confirmTwoFactorSchema = z.object({
  code: TOTP_CODE,
});

export type ConfirmTwoFactorValues = z.infer<typeof confirmTwoFactorSchema>;

export const EMPTY_CONFIRM: { code: string } = { code: "" };

/**
 * Désactivation et régénération partagent la même preuve : mot de passe actuel
 * plus un code. Le champ `code` accepte aussi bien six chiffres qu'un code de
 * récupération — quelqu'un qui a perdu son téléphone doit pouvoir sortir de la
 * situation. La forme exacte est tranchée par l'API, qui essaie l'un puis
 * l'autre ; une validation stricte ici refuserait l'un des deux par
 * construction.
 */
export const twoFactorChallengeSchema = z.object({
  password: z.string().min(1, "Le mot de passe actuel est obligatoire."),
  code: z.string().trim().min(6, "Saisissez un code de vérification."),
});

export type TwoFactorChallengeValues = z.infer<typeof twoFactorChallengeSchema>;

export const EMPTY_CHALLENGE: TwoFactorChallengeValues = {
  password: "",
  code: "",
};

/**
 * Les codes de récupération, mis en forme pour un fichier texte téléchargeable.
 *
 * Un fichier plutôt qu'un simple copier-coller : ces codes ne seront jamais
 * réaffichés, et quelqu'un qui ferme la modale sans les avoir conservés n'a
 * aucun recours en dehors d'une réinitialisation administrative. L'en-tête
 * rappelle la règle d'usage, car un fichier retrouvé dans un dossier de
 * téléchargements six mois plus tard doit pouvoir se comprendre seul.
 */
export function recoveryCodesFileContent(codes: string[], generatedAt: Date): string {
  const date = generatedAt.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return [
    "Codes de récupération GeBook",
    `Générés le ${date}`,
    "",
    "Chaque code ne fonctionne qu'une seule fois.",
    "Conservez-les hors de votre téléphone : ils servent précisément",
    "lorsque vous n'y avez plus accès.",
    "",
    ...codes,
    "",
  ].join("\n");
}

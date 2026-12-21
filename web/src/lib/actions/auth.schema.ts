import { z } from "zod";

import {
  boundedTextSchema,
  checkboxSchema,
  emailSchema,
  optionalTextSchema,
} from "@/src/lib/actions/form-validation";

/**
 * Schémas d'entrée des Server Actions d'authentification — même motif
 * `*.schema.ts` que `payment.schema.ts`.
 *
 * Ces actions sont les points d'entrée **les plus exposés** de l'application :
 * elles sont atteignables sans session, et leur `FormData` peut être forgé quoi
 * qu'affiche le formulaire.
 *
 * **Ce que ces schémas ne font pas.** Ils ne décident rien : ni qu'un compte
 * existe, ni qu'un mot de passe est le bon, ni qu'un code est encore valable.
 * Tout cela se tranche côté API, seule à détenir l'information. En particulier
 * la **politique de mot de passe n'est pas reproduite ici** (voir
 * `passwordSchema`), parce qu'une règle écrite à deux endroits finit par
 * diverger, et que la version qui compte serait alors celle qu'on ne lit pas.
 */

/**
 * Mot de passe à la connexion comme à l'inscription : présence seulement.
 *
 * Rien n'est vérifié de sa composition. La règle (longueur, majuscule,
 * minuscule, chiffre) appartient à l'API, qui la fait respecter et en rédige le
 * message. La recopier ici donnerait deux vérités, et la plus stricte des deux
 * refuserait un mot de passe que l'autre accepte.
 *
 * Elle est en revanche **annoncée** à côté du champ, dans le formulaire : dire
 * la règle n'est pas la faire appliquer.
 */
const passwordSchema = z
  .string("Le mot de passe est obligatoire.")
  .min(1, "Le mot de passe est obligatoire.");

/** Prénom et nom, aux bornes des DTO `RegisterDto` / `CreateSuperadminDto`. */
export const firstNameSchema = boundedTextSchema(
  2,
  80,
  "Le prénom doit contenir entre 2 et 80 caractères.",
);

export const lastNameSchema = optionalTextSchema(
  80,
  "Le nom ne peut pas dépasser 80 caractères.",
);

/**
 * Jeton anti-robot (Cloudflare Turnstile) : transmis tel quel, jamais inspecté.
 *
 * Sa validité se vérifie auprès de Cloudflare, depuis l'API. Un jeton absent
 * n'est pas refusé ici : c'est à l'API de dire si la protection est active sur
 * cette installation.
 */
const turnstileTokenSchema = z.string().optional();

/**
 * Les champs partagés par l'inscription publique et la création du premier
 * superadministrateur : mêmes contrôles, mêmes messages.
 */
export const accountFields = {
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  email: emailSchema,
  password: passwordSchema,
  passwordConfirmation: z
    .string("Confirmez votre mot de passe.")
    .min(1, "Confirmez votre mot de passe."),
};

/**
 * Les deux mots de passe doivent coïncider. Contrôle légitime ici : c'est une
 * égalité, pas une règle métier susceptible de changer — et le signaler avant
 * l'envoi évite de faire ressaisir deux champs masqués.
 */
export function withMatchingPasswords<T extends z.ZodObject>(schema: T) {
  return schema.refine((value) => value.password === value.passwordConfirmation, {
    path: ["passwordConfirmation"],
    message: "Les deux mots de passe ne sont pas identiques.",
  });
}

export const registerSchema = withMatchingPasswords(
  z.object({
    ...accountFields,
    acceptTerms: checkboxSchema("Vous devez accepter les conditions d’utilisation."),
    turnstileToken: turnstileTokenSchema,
  }),
);

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  turnstileToken: turnstileTokenSchema,
});

/**
 * Jeton du lien reçu par e-mail. Sa forme n'est pas contrainte au-delà de sa
 * présence : c'est un secret opaque, dont seule l'API connaît la fabrication.
 */
export const verifyEmailSchema = z.object({
  token: z
    .string("Ce lien de vérification est invalide ou a expiré.")
    .trim()
    .min(1, "Ce lien de vérification est invalide ou a expiré."),
});

/** Code à six chiffres : e-mail de connexion comme application TOTP. */
const sixDigitCodeSchema = z
  .string("Le code doit contenir 6 chiffres.")
  .transform((value) => value.replace(/\s+/g, ""))
  .refine((value) => /^\d{6}$/.test(value), {
    message: "Le code doit contenir 6 chiffres.",
  });

export const verifyLoginOtpSchema = z.object({
  email: emailSchema,
  code: sixDigitCodeSchema,
});

export const verifyTotpSchema = z.object({ code: sixDigitCodeSchema });

/**
 * Code de récupération, pour qui n'a plus son application d'authentification.
 * Même normalisation que l'API : espaces et tirets retirés, majuscules, et
 * l'alphabet sans les caractères qu'on confond à la lecture (I, L, O, 0, 1).
 */
export const verifyRecoveryCodeSchema = z.object({
  code: z
    .string("Saisissez un code de récupération valide (10 caractères).")
    .transform((value) => value.replace(/[\s-]+/g, "").toUpperCase())
    .refine((value) => /^[A-HJ-NP-Z2-9]{10}$/.test(value), {
      message: "Saisissez un code de récupération valide (10 caractères).",
    }),
});

/**
 * Renvoi d'un e-mail (lien de vérification, code de connexion) : l'adresse
 * arrive en argument d'un composant client, pas dans un formulaire.
 */
export const emailArgumentSchema = emailSchema;

/**
 * Demande d'un lien de réinitialisation (« mot de passe oublié »).
 *
 * Seule l'adresse est saisie. L'API répond toujours la même chose, que le
 * compte existe ou non : ce schéma ne vérifie donc que la forme, et surtout
 * n'apprend rien à qui essaie des adresses au hasard.
 */
export const requestPasswordResetSchema = z.object({ email: emailSchema });

/**
 * Choix du nouveau mot de passe depuis le lien reçu par e-mail.
 *
 * Le jeton tient lieu de mot de passe actuel : il n'est pas demandé, et sa
 * forme n'est pas contrainte au-delà de sa présence — c'est un secret opaque
 * dont seule l'API connaît la fabrication. Comme ailleurs, la **composition**
 * du nouveau mot de passe n'est pas vérifiée ici : voir `passwordSchema`.
 */
export const resetPasswordSchema = withMatchingPasswords(
  z.object({
    token: z
      .string("Ce lien est invalide ou a expiré.")
      .trim()
      .min(1, "Ce lien est invalide ou a expiré."),
    password: passwordSchema,
    passwordConfirmation: z
      .string("Confirmez votre mot de passe.")
      .min(1, "Confirmez votre mot de passe."),
  }),
);

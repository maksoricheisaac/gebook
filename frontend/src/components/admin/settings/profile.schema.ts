import { z } from "zod";

/**
 * Schémas du profil de l'administrateur connecté.
 *
 * Le rôle n'y figure pas, et pas par oubli : `UpdateProfileDto` côté API ne
 * l'accepte pas. Personne ne se promeut depuis son propre écran de profil.
 */

export const PROFILE_ROLE_LABELS: Record<string, string> = {
  admin: "Administrateur plateforme",
  reader: "Lecteur",
  author: "Auteur",
};

export const profileSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(2, "Le prénom doit contenir au moins 2 caractères.")
    .max(80),
  lastName: z.string().trim().max(80).optional(),
  email: z
    .string()
    .trim()
    .min(1, "L'adresse e-mail est obligatoire.")
    .email("Saisissez une adresse e-mail valide."),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Le mot de passe actuel est obligatoire."),
    newPassword: z
      .string()
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/,
        "Au moins 8 caractères, avec une majuscule, une minuscule et un chiffre.",
      ),
    newPasswordConfirmation: z.string().min(1, "Confirmez le nouveau mot de passe."),
  })
  // La confirmation porte sur le couple, pas sur un champ : elle ne peut donc
  // pas être exprimée dans la forme d'un champ seul.
  .refine((values) => values.newPassword === values.newPasswordConfirmation, {
    message: "Les mots de passe ne correspondent pas.",
    path: ["newPasswordConfirmation"],
  });

export type PasswordFormValues = z.infer<typeof passwordSchema>;

export const EMPTY_PASSWORD: PasswordFormValues = {
  currentPassword: "",
  newPassword: "",
  newPasswordConfirmation: "",
};

/**
 * Corps de la requête de mise à jour du profil.
 *
 * Un nom de famille effacé part en `undefined` et non en chaîne vide : la
 * colonne est nullable, et `""` y stockerait un nom vide plutôt qu'une absence
 * de nom.
 */
export function buildProfilePayload(values: ProfileFormValues): {
  firstName: string;
  lastName: string | undefined;
  email: string;
} {
  return {
    firstName: values.firstName,
    lastName: values.lastName || undefined,
    email: values.email,
  };
}

import { z } from "zod";

import {
  boundedTextSchema,
  emailSchema,
  optionalTextSchema,
} from "@/src/lib/actions/form-validation";

/**
 * Schémas d'entrée des Server Actions de compte.
 *
 * Les bornes reprennent celles de `UpdateProfileDto` et `ChangePasswordDto`
 * côté API. Elles ne les remplacent pas : l'API revalide tout, y compris
 * l'unicité de l'adresse et la correspondance du mot de passe actuel, qu'elle
 * seule peut trancher.
 */

export const updateProfileSchema = z.object({
  firstName: boundedTextSchema(
    2,
    80,
    "Le prénom doit contenir entre 2 et 80 caractères.",
  ),
  lastName: optionalTextSchema(80, "Le nom ne peut pas dépasser 80 caractères."),
  email: emailSchema,
});

/**
 * Même expression que `ChangePasswordDto` : au moins 8 caractères, une
 * majuscule, une minuscule et un chiffre.
 *
 * Le document validé écrit « 8 caractères minimum, dont un chiffre » sous le
 * champ. C'est la règle de l'API qui est affichée à l'écran, pas celle du
 * document : annoncer une règle plus souple que celle qui sera appliquée ferait
 * échouer un mot de passe conforme à ce que l'écran promettait.
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string("Le mot de passe actuel est obligatoire.")
      .min(1, "Le mot de passe actuel est obligatoire."),
    newPassword: z
      .string("Le nouveau mot de passe est obligatoire.")
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/,
        "Le nouveau mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.",
      ),
    newPasswordConfirmation: z.string("Confirmez le nouveau mot de passe."),
  })
  .refine((values) => values.newPassword === values.newPasswordConfirmation, {
    path: ["newPasswordConfirmation"],
    message: "Les mots de passe ne correspondent pas.",
  });

import { IsString, Matches, MinLength } from 'class-validator';

/**
 * Choix du nouveau mot de passe, depuis le lien reçu par e-mail.
 *
 * Le jeton remplace le mot de passe actuel : il n'est donc pas demandé, et
 * c'est la possession de la boîte mail qui fait office de preuve. Même règle
 * de composition que `RegisterDto` et `ChangePasswordDto` — une seule
 * politique, écrite trois fois dans la même formulation, plutôt que trois
 * politiques qui divergent.
 */
export class ResetPasswordDto {
  @IsString()
  @MinLength(1, { message: 'Ce lien est invalide ou a expiré.' })
  token!: string;

  @IsString()
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/, {
    message:
      'Le nouveau mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.',
  })
  password!: string;

  @IsString()
  passwordConfirmation!: string;
}

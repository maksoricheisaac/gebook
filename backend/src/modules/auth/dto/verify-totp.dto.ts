import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

/** Six chiffres après retrait des espaces que les applications d'authentification affichent ("123 456"). */
const TOTP_PATTERN = /^\d{6}$/;

/**
 * Saisie du code TOTP qui termine une connexion.
 *
 * Aucun champ `email`, contrairement à `VerifyLoginOtpDto` : le compte est
 * identifié par le cookie de l'étape intermédiaire, jamais par une adresse
 * fournie par l'appelant — voir `AuthService.verifyTotp()`.
 */
export class VerifyTotpDto {
  @Transform(({ value }): string => String(value ?? '').replace(/\s+/g, ''))
  @Matches(TOTP_PATTERN, { message: 'Le code doit contenir 6 chiffres.' })
  code!: string;
}

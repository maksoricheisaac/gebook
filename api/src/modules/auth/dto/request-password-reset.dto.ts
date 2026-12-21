import { Transform } from 'class-transformer';
import { IsEmail } from 'class-validator';

/**
 * Demande d'un lien de réinitialisation. Seule l'adresse est transmise : la
 * route répond toujours `204`, que le compte existe ou non — voir
 * `AuthService.requestPasswordReset()`.
 */
export class RequestPasswordResetDto {
  @Transform(({ value }): string =>
    String(value ?? '')
      .trim()
      .toLowerCase(),
  )
  @IsEmail({}, { message: 'Saisissez une adresse e-mail valide.' })
  email!: string;
}

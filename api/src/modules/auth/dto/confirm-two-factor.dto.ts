import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

const TOTP_PATTERN = /^\d{6}$/;

/** Premier code saisi pour confirmer un enrôlement — c'est lui qui active la protection. */
export class ConfirmTwoFactorDto {
  @Transform(({ value }): string => String(value ?? '').replace(/\s+/g, ''))
  @Matches(TOTP_PATTERN, { message: 'Le code doit contenir 6 chiffres.' })
  code!: string;
}

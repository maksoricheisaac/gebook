import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

/**
 * Dix caractères de l'alphabet de `RecoveryCodeService`, le tiret de
 * présentation et la casse étant normalisés avant validation : `abcde-fghjk`,
 * `ABCDE-FGHJK` et `ABCDEFGHJK` désignent le même code.
 */
const RECOVERY_PATTERN = /^[A-HJ-NP-Z2-9]{10}$/;

export class VerifyRecoveryCodeDto {
  @Transform(({ value }): string =>
    String(value ?? '')
      .replace(/[\s-]+/g, '')
      .toUpperCase(),
  )
  @Matches(RECOVERY_PATTERN, {
    message: 'Saisissez un code de récupération valide (10 caractères).',
  })
  code!: string;
}

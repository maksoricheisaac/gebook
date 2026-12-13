import { Transform } from 'class-transformer';
import { IsString, MinLength } from 'class-validator';

/**
 * Authentification supplémentaire exigée pour désactiver le second facteur ou
 * régénérer les codes de récupération : le mot de passe **et** un code.
 *
 * `code` accepte aussi bien six chiffres (TOTP) qu'un code de récupération :
 * quelqu'un qui a perdu son téléphone doit pouvoir sortir de la situation avec
 * un code de secours. Le format exact est tranché par
 * `TwoFactorService.assertSecondFactor()`, qui essaie l'un puis l'autre — une
 * validation de forme stricte ici refuserait l'un des deux par construction.
 */
export class DisableTwoFactorDto {
  @IsString()
  @MinLength(1, { message: 'Le mot de passe actuel est obligatoire.' })
  password!: string;

  @Transform(({ value }): string => String(value ?? '').trim())
  @IsString()
  @MinLength(6, { message: 'Saisissez un code de vérification.' })
  code!: string;
}

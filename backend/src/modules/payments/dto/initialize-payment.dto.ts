import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { normalizePhoneDigits } from '../phone';

export class InitializePaymentDto {
  @IsString()
  @MaxLength(50)
  orderNumber!: string;

  /**
   * Facultatif : à défaut, le réglage `default_payment_provider` s'applique. Le
   * choix du prestataire est un réglage métier, pas une variable d'environnement
   * (audit §33 — « où vivent les secrets »).
   */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Matches(/^[a-z0-9_]+$/, {
    message: 'Le code du prestataire est invalide.',
  })
  @Transform(({ value }): string => String(value ?? '').trim())
  providerCode?: string;

  /**
   * Requis par les prestataires qui déclenchent eux-mêmes le paiement
   * (SasPay : « softpay », un push envoyé sur le téléphone du lecteur), au
   * format international sans signe « + » (ex. `242066600000`). À défaut, le
   * numéro enregistré sur le compte du lecteur s'applique.
   */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Transform(({ value }): unknown =>
    typeof value === 'string' ? normalizePhoneDigits(value) : value,
  )
  @Matches(/^\d{8,20}$/, {
    message:
      'Le numéro de téléphone doit être au format international, chiffres uniquement.',
  })
  customerPhone?: string;

  /**
   * Code de réseau propre au prestataire (ex. `mtn_cg` pour SasPay) —
   * identifie l'opérateur Mobile Money choisi par le lecteur, parmi ceux que
   * `GET /payments/networks` remonte depuis le prestataire. Ignoré par les
   * prestataires qui n'en ont pas besoin.
   */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Matches(/^[a-z0-9_]+$/, {
    message: 'Le code de canal est invalide.',
  })
  providerChannel?: string;
}

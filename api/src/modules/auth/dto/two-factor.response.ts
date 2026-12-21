import type { TwoFactorStatus } from '../two-factor.service';

/**
 * État de la protection d'un compte, tel qu'exposé par l'API.
 *
 * Ne contient ni secret, ni code : seulement des booléens, une date et des
 * compteurs. C'est la forme qui garantit la règle « le secret TOTP n'apparaît
 * dans aucune réponse » — il n'y a tout simplement pas de champ où le mettre.
 */
export interface TwoFactorStatusResponse {
  enabled: boolean;
  confirmedAt: string | null;
  mandatory: boolean;
  required: boolean;
  recoveryCodes: { total: number; remaining: number };
}

export function toTwoFactorStatusResponse(
  status: TwoFactorStatus,
): TwoFactorStatusResponse {
  return {
    enabled: status.enabled,
    confirmedAt: status.confirmedAt?.toISOString() ?? null,
    mandatory: status.mandatory,
    required: status.required,
    recoveryCodes: status.recoveryCodes,
  };
}

/**
 * Réponse des deux seules routes qui remettent des codes de récupération en
 * clair : la confirmation d'enrôlement et la régénération. Nommée séparément
 * pour que ce caractère exceptionnel reste visible à la lecture du contrôleur.
 */
export interface RecoveryCodesResponse {
  recoveryCodes: string[];
}

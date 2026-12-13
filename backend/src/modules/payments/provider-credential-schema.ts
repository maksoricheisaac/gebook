/**
 * Décrit les champs d'identifiants attendus par chaque pilote — saisis depuis
 * Superadmin → Paiements → Configurer, chiffrés en base
 * (`payment_provider_credentials`) et lus via `ProviderConfigService`.
 *
 * Un nouveau prestataire n'exige jamais de migration ici (clé/valeur en base) :
 * seulement une entrée dans `PROVIDER_CREDENTIAL_SCHEMAS`, en plus de son
 * pilote — même règle que `payments.module.ts` : « ajouter un prestataire
 * consiste à écrire une classe et à l'enregistrer, aucun autre fichier ne
 * change » (ce fichier-ci excepté, puisque lui seul sait quels champs existent).
 */
export interface CredentialFieldSpec {
  /** Propre au prestataire (ex. `apiKey`, `siteId`) — jamais un nom de variable d'environnement. */
  key: string;
  /** Affiché dans le formulaire Superadmin. */
  label: string;
  /** `true` : champ mot de passe, jamais renvoyé — même en aperçu — par une route Superadmin. */
  secret: boolean;
  required: boolean;
  /** Variable `.env` de repli tant qu'aucune valeur n'est enregistrée en base — voir `ProviderConfigService.get()`. */
  envFallback?: string;
}

export const PROVIDER_CREDENTIAL_SCHEMAS: Record<
  string,
  readonly CredentialFieldSpec[]
> = {
  fake: [],
  saspay: [
    {
      key: 'apiUrl',
      label: "URL de l'API",
      secret: false,
      required: false,
      envFallback: 'SASPAY_API_URL',
    },
    {
      key: 'apiKey',
      label: 'Clé API (sk_test_... ou sk_live_...)',
      secret: true,
      required: true,
      envFallback: 'SASPAY_API_KEY',
    },
    {
      key: 'webhookSecret',
      label: 'Secret de signature des notifications',
      secret: true,
      required: true,
      envFallback: 'SASPAY_WEBHOOK_SECRET',
    },
    {
      key: 'country',
      label:
        'Pays de repli (ISO 2 lettres, ex. CG) — utilisé seulement si la ' +
        'grille tarifaire SasPay est injoignable',
      secret: false,
      required: false,
      envFallback: 'SASPAY_COUNTRY',
    },
    {
      key: 'network',
      label: 'Réseau par défaut (ex. mtn_cg)',
      secret: false,
      required: false,
      envFallback: 'SASPAY_NETWORK',
    },
    {
      key: 'feeChargeMode',
      label: 'Traitement des frais (ADD_ON ou DEDUCTED)',
      secret: false,
      required: false,
      envFallback: 'SASPAY_FEE_CHARGE_MODE',
    },
  ],
};

export function credentialFieldsFor(
  providerCode: string,
): readonly CredentialFieldSpec[] {
  return PROVIDER_CREDENTIAL_SCHEMAS[providerCode] ?? [];
}

export interface FeexPayEnvironmentFields {
  NODE_ENV: string;
  FEEXPAY_API_URL?: string;
  FEEXPAY_NETWORK?: string;
  FEEXPAY_MIN_AMOUNT?: string;
  FEEXPAY_MAX_AMOUNT?: string;
}

/**
 * Valeurs FeexPay saisies dans l'environnement : vérifiées dès le démarrage
 * pour qu'une faute de frappe ne se découvre pas au premier paiement d'un
 * lecteur. Les secrets (`FEEXPAY_API_KEY`) ne sont jamais recopiés dans un
 * message.
 */
export function validateFeexPayEnvironment(
  environment: FeexPayEnvironmentFields,
): void {
  const url = environment.FEEXPAY_API_URL;
  if (url) {
    let parsed: URL | null = null;
    try {
      parsed = new URL(url);
    } catch {
      parsed = null;
    }
    if (!parsed || !['https:', 'http:'].includes(parsed.protocol)) {
      throw new Error(
        'Configuration refusée : FEEXPAY_API_URL doit être une URL valide (ex. https://api-v2.feexpay.me).',
      );
    }
    if (environment.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
      throw new Error(
        'Configuration refusée : FEEXPAY_API_URL doit utiliser HTTPS en production ' +
          '(la clé API voyage dans chaque requête).',
      );
    }
  }

  const network = environment.FEEXPAY_NETWORK;
  if (network && !/^[a-z0-9_]+$/.test(network)) {
    throw new Error(
      'Configuration refusée : FEEXPAY_NETWORK doit ressembler à « mtn_cg » (minuscules, chiffres, « _ »).',
    );
  }

  const bounds = (['FEEXPAY_MIN_AMOUNT', 'FEEXPAY_MAX_AMOUNT'] as const).map(
    (key) => {
      const raw = environment[key];
      if (!raw) return undefined;
      const value = Number(raw);
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error(
          `Configuration refusée : ${key} doit être un entier strictement positif.`,
        );
      }
      return value;
    },
  );
  const [min, max] = bounds;
  if (min !== undefined && max !== undefined && min > max) {
    throw new Error(
      'Configuration refusée : FEEXPAY_MIN_AMOUNT ne peut pas dépasser FEEXPAY_MAX_AMOUNT.',
    );
  }
}

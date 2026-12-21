export interface SasPayEnvironmentFields {
  NODE_ENV: string;
  SASPAY_API_URL?: string;
  SASPAY_API_KEY?: string;
  SASPAY_COUNTRY?: string;
  SASPAY_NETWORK?: string;
  SASPAY_FEE_CHARGE_MODE?: string;
}

/**
 * Valeurs SasPay saisies dans l'environnement : vérifiées dès le démarrage
 * pour qu'une faute de frappe ne se découvre pas au premier paiement d'un
 * lecteur.
 *
 * Les secrets (`SASPAY_API_KEY`, `SASPAY_WEBHOOK_SECRET`) ne sont jamais
 * recopiés dans un message d'erreur. La clé d'API fait pourtant l'objet d'un
 * contrôle à part : son préfixe (`sk_test_` / `sk_live_`) dit à lui seul dans
 * quel environnement on encaisse, et se tromper là-dessus coûte soit des
 * paiements fantômes en recette, soit de vrais débits en développement.
 */
export function validateSasPayEnvironment(
  environment: SasPayEnvironmentFields,
): void {
  const url = environment.SASPAY_API_URL;
  if (url) {
    let parsed: URL | null = null;
    try {
      parsed = new URL(url);
    } catch {
      parsed = null;
    }
    if (!parsed || !['https:', 'http:'].includes(parsed.protocol)) {
      throw new Error(
        'Configuration refusée : SASPAY_API_URL doit être une URL valide ' +
          '(ex. https://api.saspay.me/api/v1).',
      );
    }
    if (environment.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
      throw new Error(
        'Configuration refusée : SASPAY_API_URL doit utiliser HTTPS en production ' +
          '(la clé API voyage dans chaque requête).',
      );
    }
  }

  const apiKey = environment.SASPAY_API_KEY;
  if (apiKey) {
    if (!/^sk_(test|live)_/.test(apiKey)) {
      throw new Error(
        'Configuration refusée : SASPAY_API_KEY doit commencer par « sk_test_ » ' +
          'ou « sk_live_ ».',
      );
    }
    // Une clé de production hors production encaisserait de vrais paiements
    // depuis une installation de développement : refusé, jamais toléré avec
    // un simple avertissement.
    if (
      environment.NODE_ENV !== 'production' &&
      apiKey.startsWith('sk_live_')
    ) {
      throw new Error(
        'Configuration refusée : une clé SASPAY_API_KEY de production ' +
          '(« sk_live_ ») est interdite hors production. Utilisez une clé ' +
          '« sk_test_ ».',
      );
    }
  }

  const country = environment.SASPAY_COUNTRY;
  if (country && !/^[A-Za-z]{2}$/.test(country)) {
    throw new Error(
      'Configuration refusée : SASPAY_COUNTRY doit être un code pays ISO à ' +
        '2 lettres (ex. CG).',
    );
  }

  const network = environment.SASPAY_NETWORK;
  if (network && !/^[a-z0-9_]+$/.test(network)) {
    throw new Error(
      'Configuration refusée : SASPAY_NETWORK doit ressembler à « mtn_cg » ' +
        '(minuscules, chiffres, « _ »).',
    );
  }

  const feeMode = environment.SASPAY_FEE_CHARGE_MODE;
  if (feeMode && !['ADD_ON', 'DEDUCTED'].includes(feeMode.toUpperCase())) {
    throw new Error(
      'Configuration refusée : SASPAY_FEE_CHARGE_MODE doit valoir « ADD_ON » ' +
        'ou « DEDUCTED ».',
    );
  }
}

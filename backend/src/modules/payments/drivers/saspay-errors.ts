import {
  InvalidProviderResponse,
  PaymentRejectedByProvider,
  ProviderUnavailable,
  type PaymentProviderError,
} from '../provider-errors';

/**
 * Traduction des erreurs SasPay en erreurs internes.
 *
 * Les codes listés ici sont **exactement** ceux que la spécification OpenAPI
 * de SasPay documente (`/api-reference/openapi.json`, descriptions des
 * réponses 403 et 422 de `POST /payments/softpay/` et
 * `POST /payouts/initialize/`), plus les codes de statut HTTP décrits par la
 * documentation d'intégration. Aucun code n'est inventé : un code inconnu
 * retombe sur `ERR_PROVIDER_REJECTED` plutôt que d'être deviné.
 *
 * Le message du prestataire n'est jamais relayé tel quel au frontend : il
 * nomme la devise, le pays, le réseau ou la configuration du marchand
 * (« La devise XOF ne correspond pas au pays CM. »), détails d'exploitation
 * qui n'ont rien à faire dans un navigateur.
 */
const USER_MESSAGES: Record<string, string> = {
  // --- Configuration ou compte marchand : jamais la faute du lecteur. ---
  ERR_INVALID_API_KEY:
    'Le service de paiement est momentanément indisponible. Veuillez réessayer plus tard.',
  ERR_API_KEY_SCOPE_FORBIDDEN:
    'Le service de paiement est momentanément indisponible. Veuillez réessayer plus tard.',
  ERR_IP_NOT_WHITELISTED:
    'Le service de paiement est momentanément indisponible. Veuillez réessayer plus tard.',
  ERR_PAYOUT_NOT_ENABLED:
    'Le service de paiement est momentanément indisponible. Veuillez réessayer plus tard.',
  ERR_WALLET_FROZEN:
    'Le service de paiement est momentanément indisponible. Veuillez réessayer plus tard.',
  ERR_INVALID_COUNTRY:
    'Le service de paiement est momentanément indisponible. Veuillez réessayer plus tard.',
  ERR_NO_EXCHANGE_RATE:
    'Le service de paiement est momentanément indisponible. Veuillez réessayer plus tard.',
  ERR_CURRENCY_COUNTRY_MISMATCH:
    'Le service de paiement est momentanément indisponible. Veuillez réessayer plus tard.',

  // --- Refus exploitables par le lecteur. ---
  ERR_INVALID_METHOD:
    "L'opérateur Mobile Money choisi n'est pas disponible. Choisissez-en un autre.",
  ERR_MISSING_METHOD: 'Veuillez choisir un opérateur Mobile Money.',
  ERR_NO_ROUTE_AVAILABLE:
    "L'opérateur Mobile Money est indisponible pour le moment. Réessayez dans un instant.",
  ERR_INVALID_CUSTOMER:
    'Vos informations de paiement sont incomplètes ou invalides.',
  ERR_INVALID_PHONE_NUMBER:
    'Le numéro de téléphone est invalide pour cet opérateur.',
  ERR_INVALID_AMOUNT:
    'Le montant de la commande est refusé par le prestataire.',
  ERR_PREPAYMENT_OTP_MISSING:
    'Cet opérateur exige un code de confirmation. Générez-le depuis votre téléphone puis réessayez.',
  ERR_INSUFFICIENT_BALANCE:
    'Solde insuffisant sur le compte Mobile Money. Rechargez-le puis réessayez.',
  ERR_EXPIRED:
    'Cette demande de paiement a expiré. Veuillez en ouvrir une nouvelle.',
  ERR_RATE_LIMIT_EXCEEDED:
    'Trop de demandes de paiement. Veuillez patienter un instant puis réessayer.',
  ERR_NOT_FOUND: 'Transaction introuvable chez le prestataire.',
  ERR_PROVIDER_REJECTED: 'La demande de paiement a été refusée.',
};

/**
 * Codes documentés par SasPay → code interne. Ordre significatif : le premier
 * motif reconnu l'emporte.
 */
const CODE_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/API_KEY_SCOPE_FORBIDDEN/, 'ERR_API_KEY_SCOPE_FORBIDDEN'],
  [/IP_NOT_WHITELISTED/, 'ERR_IP_NOT_WHITELISTED'],
  [/PAYOUT_NOT_ENABLED/, 'ERR_PAYOUT_NOT_ENABLED'],
  [/WALLET_FROZEN/, 'ERR_WALLET_FROZEN'],
  [/CURRENCY_COUNTRY_MISMATCH/, 'ERR_CURRENCY_COUNTRY_MISMATCH'],
  [/NO_EXCHANGE_RATE/, 'ERR_NO_EXCHANGE_RATE'],
  [/INVALID_COUNTRY/, 'ERR_INVALID_COUNTRY'],
  [/MISSING_METHOD/, 'ERR_MISSING_METHOD'],
  [/INVALID_METHOD/, 'ERR_INVALID_METHOD'],
  [/NO_ROUTE_AVAILABLE/, 'ERR_NO_ROUTE_AVAILABLE'],
  [/PREPAYMENT_OTP_MISSING/, 'ERR_PREPAYMENT_OTP_MISSING'],
  [/INVALID_CUSTOMER/, 'ERR_INVALID_CUSTOMER'],
  [/INSUFFICIENT_BALANCE/, 'ERR_INSUFFICIENT_BALANCE'],
  [/IDEMPOTENCY/, 'ERR_IDEMPOTENCY_CONFLICT'],
  [/NOT_FOUND/, 'ERR_NOT_FOUND'],
];

function stringField(body: unknown, key: string): string {
  if (typeof body !== 'object' || body === null) return '';
  const value = (body as Record<string, unknown>)[key];
  return typeof value === 'string' ? value.toUpperCase() : '';
}

/**
 * Code interne déduit du corps d'erreur SasPay (`{"message": "...", "code":
 * "..."}`) puis, à défaut, du statut HTTP.
 */
export function classifySasPayCode(status: number, body: unknown): string {
  const haystack = [
    stringField(body, 'code'),
    stringField(body, 'message'),
    stringField(body, 'detail'),
  ].join(' ');

  for (const [pattern, code] of CODE_PATTERNS) {
    if (pattern.test(haystack)) return code;
  }

  // Tableau des statuts de la documentation d'intégration SasPay.
  if (status === 401) return 'ERR_INVALID_API_KEY';
  if (status === 404) return 'ERR_NOT_FOUND';
  if (status === 409) return 'ERR_IDEMPOTENCY_CONFLICT';
  if (status === 410) return 'ERR_EXPIRED';
  if (status === 429) return 'ERR_RATE_LIMIT_EXCEEDED';
  return 'ERR_PROVIDER_REJECTED';
}

/**
 * Traduit une réponse d'erreur SasPay en erreur interne.
 *
 * Deux cas d'**issue incertaine** (`isUncertainProviderError`), où le paiement
 * local ne doit surtout pas être marqué en échec :
 *
 * - `409` (conflit d'idempotence) : SasPay dit avoir déjà vu cette clé, ou
 *   l'appel d'origine est encore en cours. La demande a donc pu aboutir —
 *   la documentation l'écrit noir sur blanc : « ne pas réexécuter sans
 *   vérifier ». Le service interroge alors le statut au lieu de relancer.
 * - `5xx` sans motif métier : la demande a pu être prise en compte sans que
 *   la réponse nous parvienne.
 *
 * Tout le reste est un refus **définitif** : aucune somme n'a été prélevée,
 * réessayer à l'identique ne sert à rien.
 */
export function sasPayFailure(
  providerCode: string,
  status: number,
  body: unknown,
): PaymentProviderError {
  const code = classifySasPayCode(status, body);

  if (code === 'ERR_IDEMPOTENCY_CONFLICT') {
    return new InvalidProviderResponse(providerCode, code);
  }
  if (status >= 500 && code === 'ERR_PROVIDER_REJECTED') {
    return new ProviderUnavailable(providerCode, { status, code });
  }
  return new PaymentRejectedByProvider(
    providerCode,
    code,
    USER_MESSAGES[code] ?? USER_MESSAGES.ERR_PROVIDER_REJECTED,
    { status, code },
  );
}

export function rejection(
  providerCode: string,
  code: string,
): PaymentRejectedByProvider {
  return new PaymentRejectedByProvider(
    providerCode,
    code,
    USER_MESSAGES[code] ?? USER_MESSAGES.ERR_PROVIDER_REJECTED,
  );
}

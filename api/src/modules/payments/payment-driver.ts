/**
 * Contrat que tout prestataire de paiement doit remplir.
 *
 * Le cœur de GeBook ne connaît aucun prestataire en particulier (règle métier
 * n° 22) : il ne manipule que cette interface. Ajouter un prestataire consiste à
 * écrire une classe et à l'enregistrer dans `PaymentsModule` — aucun autre fichier
 * ne change.
 *
 * Trois corrections par rapport au contrat PHP d'origine (audit §17 et §33) :
 *
 * - les montants sont des entiers d'unités mineures, jamais des flottants ;
 * - GeBook fournit sa propre clé d'idempotence à l'initialisation ;
 * - `parseWebhook()` reçoit le corps **brut** et se contente d'analyser et de
 *   vérifier. Le traitement métier appartient à `PaymentsService`, seul à
 *   connaître les règles de GeBook.
 */

/** Jeton d'injection multi-fournisseurs : chaque pilote s'enregistre dessous. */
export const PAYMENT_DRIVER = Symbol('PAYMENT_DRIVER');

/** Reflète les colonnes `supports_*` de `payment_providers`. */
export interface DriverCapabilities {
  supportsMobileMoney: boolean;
  supportsCard: boolean;
  supportsRefund: boolean;
}

export interface PaymentInitRequest {
  /** Clé d'idempotence émise par GeBook, propre à cette tentative de paiement. */
  idempotencyKey: string;
  orderNumber: string;
  amountMinor: number;
  currency: string;
  customerEmail: string;
  /** Page vers laquelle le prestataire renvoie le lecteur une fois l'opération finie. */
  returnUrl: string;
  /**
   * Facultatifs : certains prestataires (SasPay) déclenchent le paiement
   * eux-mêmes (« softpay », un push envoyé sur le téléphone du lecteur) au
   * lieu d'exposer seulement une page de paiement hébergée — sans numéro de
   * téléphone ni canal (réseau Mobile Money), ils ne peuvent rien initier. Un
   * pilote qui n'en a pas besoin (Fake) les ignore simplement.
   */
  customerPhone?: string;
  channel?: string;
  /**
   * Facultatifs ici, requis par certains prestataires : SasPay exige
   * `first_name` et `last_name` dans l'objet `customer` de
   * `POST /payments/softpay/`. Transmis depuis le compte du lecteur, jamais
   * fabriqués — un pilote qui en a besoin et ne les reçoit pas refuse la
   * demande avec un message explicite plutôt que d'inventer un nom, qui se
   * retrouverait ensuite dans un rapprochement bancaire.
   */
  customerFirstName?: string;
  customerLastName?: string;
  /**
   * Code obtenu par le lecteur sur son téléphone **avant** le paiement, exigé
   * par certains réseaux (`otp_required` dans les tarifs SasPay — Orange Côte
   * d'Ivoire par exemple). Absent sur les réseaux qui n'en demandent pas.
   */
  otp?: string;
}

export interface PaymentInitResult {
  providerTransactionId: string;
  providerReference: string | null;
  /** Page de paiement du prestataire. `null` si le paiement se règle hors ligne. */
  checkoutUrl: string | null;
  raw: unknown;
}

/** Résultat d'une interrogation directe du prestataire. */
export interface PaymentVerification {
  transactionId: string;
  /**
   * `pending` : le prestataire n'a pas encore tranché. Ce n'est ni un succès ni
   * un échec — l'appelant ne doit rien livrer et doit reposer la question plus
   * tard.
   */
  outcome: PaymentOutcome | 'pending';
  paidAmountMinor: number;
  feeMinor: number;
  raw: unknown;
}

/**
 * Issue d'un paiement, exprimée dans le vocabulaire de GeBook. Chaque pilote
 * traduit le vocabulaire de son prestataire vers ces trois valeurs, ce qui évite
 * de disséminer des `switch` sur des chaînes propriétaires dans le service.
 */
export type PaymentOutcome = 'successful' | 'failed' | 'cancelled';

/**
 * Notification **refusée** : son émetteur n'est pas établi, ou son contenu est
 * inexploitable. Elle est enregistrée, ne déclenche aucun traitement, et
 * l'appelant répond une erreur — le prestataire réessaiera, ce qui est
 * souhaitable quand le refus vient d'une indisponibilité passagère de notre
 * côté.
 */
export interface WebhookRejected {
  signatureValid: false;
  /** Motif journalisé dans `payment_events.error_message`. */
  reason: string;
  eventId: string | null;
  eventType: string | null;
  payload: unknown;
}

/**
 * Notification **authentique mais sans effet** : la signature est vérifiée, et
 * il n'y a simplement aucune issue de paiement à appliquer — un événement d'une
 * autre famille (`wallet_transfer.*`, `settlement.*`, le `webhook.test` du
 * tableau de bord) ou un statut encore non définitif.
 *
 * Distincte de `WebhookRejected`, et la distinction n'est pas cosmétique :
 * l'appelant répond un accusé de réception (2xx), comme le demande la
 * documentation SasPay (« répondre rapidement 2xx puis traiter »). Refuser ces
 * notifications déclenchait cinq réessais côté prestataire et affichait en
 * échec, dans son tableau de bord, des livraisons parfaitement valides.
 *
 * `outcome: null` sert de discriminant : rien à appliquer, par construction.
 */
export interface WebhookIgnored {
  signatureValid: true;
  outcome: null;
  /** Motif journalisé dans `payment_events.error_message`. */
  reason: string;
  eventId: string | null;
  eventType: string | null;
  payload: unknown;
}

export interface WebhookAccepted {
  signatureValid: true;
  /** Identifiant de l'événement chez le prestataire : porte l'idempotence (règle n° 8). */
  eventId: string;
  eventType: string;
  transactionId: string;
  outcome: PaymentOutcome;
  paidAmountMinor: number;
  feeMinor: number;
  paymentMethod: string | null;
  payload: unknown;
}

export type WebhookParseResult =
  WebhookAccepted | WebhookIgnored | WebhookRejected;

export interface RefundResult {
  refunded: boolean;
  raw: unknown;
}

/** Résultat d'un test de connectivité réel — jamais fabriqué (Superadmin §9). */
export interface ConnectionTestResult {
  ok: boolean;
  /** Message affichable tel quel : « Connexion réussie » ou « Échec — Cause : ... ». */
  detail: string;
}

/**
 * Canal de paiement proposable au lecteur : un opérateur Mobile Money chez les
 * prestataires qui en distinguent plusieurs (`network` chez SasPay).
 *
 * `code` part tel quel dans `PaymentInitRequest.channel` ; `label` est le seul
 * texte affiché.
 */
export interface PaymentChannel {
  code: string;
  label: string;
  /**
   * Pays du canal, ISO 3166-1 alpha-2. SasPay couvre plusieurs pays d'Afrique
   * et un même compte marchand peut en servir plusieurs : le pays accompagne
   * donc chaque canal, pour que l'écran puisse les regrouper et que le pilote
   * route le paiement sans supposer un pays unique.
   */
  country: string;
  countryName: string;
  /** Devise du pays, à titre indicatif : l'encaissement convertit. */
  currency: string;
  /** Le réseau exige un code obtenu par le client AVANT le paiement. */
  otpRequired: boolean;
  /** Marche à suivre pour obtenir ce code, telle que le prestataire la rédige. */
  otpInstructions: string;
}

export interface PaymentDriver {
  /** Doit correspondre à `payment_providers.code`. */
  readonly code: string;
  readonly capabilities: DriverCapabilities;

  initialize(request: PaymentInitRequest): Promise<PaymentInitResult>;

  verify(transactionId: string): Promise<PaymentVerification>;

  /**
   * Analyse et vérifie une notification. Reçoit le corps brut, sans quoi aucune
   * signature HMAC ne pourrait être recalculée : `JSON.parse` puis `JSON.stringify`
   * ne redonne pas octet pour octet le message signé par le prestataire.
   *
   * Asynchrone : certains prestataires ne mettent jamais le
   * véritable statut dans le corps de la notification, précisément pour
   * empêcher une notification forgée de suffire — le pilote doit alors
   * rappeler l'API de vérification du prestataire *depuis cette méthode*
   * avant de savoir quel `outcome` renvoyer (brief : « ne jamais faire
   * confiance au seul corps brut du webhook si une API de vérification
   * serveur-à-serveur existe »). Un pilote qui n'en a pas besoin (Fake,
   * retourne simplement une valeur déjà résolue.
   *
   * Ne lève jamais : une notification illisible doit pouvoir être enregistrée.
   */
  parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<WebhookParseResult>;

  refund(transactionId: string, amountMinor: number): Promise<RefundResult>;

  /**
   * Canaux réellement disponibles chez le prestataire, pour que le lecteur
   * choisisse son opérateur avant de payer.
   *
   * Optionnel, et c'est tout l'intérêt : un prestataire qui n'a qu'un seul
   * canal (Fake) ne l'implémente pas, et le cœur de GeBook n'a pas à savoir
   * lequel fait quoi. La liste vient toujours du prestataire — aucun code
   * d'opérateur n'est écrit en dur côté GeBook, puisqu'il dépend du compte
   * marchand et des pays réellement ouverts.
   */
  listChannels?(): Promise<PaymentChannel[]>;

  /**
   * Test de connectivité réel pour le bouton Superadmin « Tester la
   * connexion ». Optionnel : un pilote qui ne l'implémente pas signale
   * explicitement (dans `AdminPaymentProvidersService`) qu'aucun test n'est
   * disponible, plutôt que de laisser croire à un succès fabriqué.
   */
  testConnection?(): Promise<ConnectionTestResult>;
}

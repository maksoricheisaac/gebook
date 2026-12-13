import { Injectable, Logger } from '@nestjs/common';
import { maskPhone, normalizePhoneDigits } from '../phone';
import { ProviderConfigService } from '../provider-config.service';
import type {
  ConnectionTestResult,
  DriverCapabilities,
  PaymentChannel,
  PaymentDriver,
  PaymentInitRequest,
  PaymentInitResult,
  PaymentOutcome,
  PaymentVerification,
  RefundResult,
  WebhookParseResult,
} from '../payment-driver';
import { InvalidProviderResponse } from '../provider-errors';
import { rejection } from './saspay-errors';
import {
  readHeader,
  safeErrorDetail,
  SASPAY_PROVIDER_CODE,
  SasPayHttpClient,
  type SasPayTransaction,
} from './saspay-http';

export { SASPAY_PROVIDER_CODE };

const NETWORK_CODE = /^[a-z0-9_]+$/;
const INTERNATIONAL_PHONE = /^\d{8,15}$/;

interface SasPaySoftPayResponse {
  message?: string;
  id?: string;
  status?: string;
  checkout_url?: string;
}

/**
 * Pilote pay-in SasPay (Mobile Money et carte, Afrique de l'Ouest et
 * centrale).
 *
 * SasPay déclenche lui-même le paiement (`POST /payments/softpay/`, un push
 * envoyé sur le téléphone du lecteur) : `initialize()` exige donc un numéro
 * de téléphone et un réseau (`network`), plus le pays de ce réseau.
 *
 * **Multi-pays par construction.** SasPay couvre plusieurs pays d'Afrique
 * (Bénin, Congo, Côte d'Ivoire, Sénégal…) et un même compte marchand peut en
 * servir plusieurs. Le pays envoyé est donc celui du réseau choisi, lu dans
 * `GET /pricing/my-rates/` — jamais une constante du déploiement : `mtn_bj`
 * avec `country: "CG"` n'est pas un paiement congolais, c'est une demande
 * incohérente.
 *
 * **Aucun code de réseau n'est codé en dur.** La liste vient de SasPay
 * (`listChannels()` ci-dessous) et alimente le choix proposé au lecteur :
 * deviner `mtn_bj`, `orange_sn` ou `wave_ci` reviendrait à inventer ce que
 * la spécification ne garantit pas pour *ce* compte marchand.
 *
 * **`checkout_url` n'est pas décorative.** Elle est vide sur un push direct
 * (MTN Bénin…) mais **non vide** sur Wave, Orange Money, Djamo ou carte : il
 * faut alors y rediriger le lecteur, sinon aucun paiement n'a lieu. Le champ
 * est donc remonté tel quel, et `PaymentsService` le renvoie au frontend qui
 * redirige.
 *
 * **Deux barrières avant de livrer, et non une.** SasPay signe ses
 * notifications (HMAC SHA-256 sur `{timestamp}.{corps brut}`) :
 * `parseWebhook()` vérifie cette signature *puis* rappelle malgré tout
 * `GET /payments/{id}/verify/` avant de trancher. La signature prouve
 * l'émetteur, pas la fraîcheur du statut — et la documentation SasPay est
 * explicite : « Un délai, un retour de redirection ou un callback ne prouvent
 * rien. Le statut réel vient de `verify` ». Le statut porté par le corps de la
 * notification n'est donc jamais utilisé tel quel.
 */
@Injectable()
export class SasPayPaymentDriver implements PaymentDriver {
  readonly code = SASPAY_PROVIDER_CODE;

  private readonly logger = new Logger(SasPayPaymentDriver.name);

  private readonly http: SasPayHttpClient;

  readonly capabilities: DriverCapabilities = {
    supportsMobileMoney: true,
    // La page de paiement hébergée de SasPay accepte la carte (`checkout_url`
    // non vide sur ce canal).
    supportsCard: true,
    // Aucune route de remboursement n'existe dans la spécification OpenAPI de
    // SasPay — vérifié endpoint par endpoint, et non supposé depuis une page
    // de documentation.
    supportsRefund: false,
  };

  constructor(providerConfig: ProviderConfigService) {
    this.http = new SasPayHttpClient(providerConfig, this.logger);
  }

  async initialize(request: PaymentInitRequest): Promise<PaymentInitResult> {
    const network = request.channel ?? (await this.http.defaultNetwork());
    if (!network || !NETWORK_CODE.test(network)) {
      throw rejection(this.code, 'ERR_MISSING_METHOD');
    }

    const country = await this.resolveCountry(network);
    const phone = this.validatePhone(request.customerPhone);
    const customer = this.buildCustomer(request, phone);
    const feeChargeMode = await this.http.feeChargeMode();
    const startedAt = Date.now();

    const response = await this.http.post<SasPaySoftPayResponse>(
      'payin.softpay',
      '/payments/softpay/',
      {
        amount: SasPayHttpClient.decimalAmount(request.amountMinor),
        currency: request.currency,
        country,
        network,
        description: this.sanitizeText(
          `Commande GeBook ${request.orderNumber}`,
        ),
        customer,
        // Référence métier non sensible : jamais de donnée personnelle ici.
        metadata: { order_number: request.orderNumber },
        ...(feeChargeMode ? { fee_charge_mode: feeChargeMode } : {}),
        // Exigé avant paiement par certains réseaux (`otp_required`). Omis
        // quand le lecteur n'en a pas saisi : SasPay répond alors
        // `422 prepayment_otp_missing`, que `saspay-errors.ts` traduit en une
        // consigne lisible plutôt qu'en « demande refusée ».
        ...(request.otp ? { otp: request.otp } : {}),
      },
      // Idempotence obligatoire en pratique sur cette route : une même clé
      // rejouée renvoie la réponse d'origine au lieu de pousser un second
      // paiement sur le téléphone du lecteur.
      request.idempotencyKey,
    );

    if (!response.id) {
      throw new InvalidProviderResponse(
        this.code,
        'réponse sans identifiant de transaction',
      );
    }

    this.logger.log(
      JSON.stringify({
        event: 'payment.initiated',
        provider: this.code,
        network,
        country,
        providerTransactionId: response.id,
        status: response.status,
        // Dit si le lecteur doit être redirigé — l'URL elle-même n'est pas
        // journalisée, elle vaut jeton de paiement.
        hasCheckoutUrl: Boolean(response.checkout_url),
        phone: maskPhone(phone),
        durationMs: Date.now() - startedAt,
      }),
    );

    return {
      providerTransactionId: response.id,
      providerReference: response.id,
      // Vide sur un push direct, non vide sur Wave/Orange/Djamo/carte : une
      // chaîne vide devient `null` pour que l'appelant n'affiche jamais un
      // lien « Reprendre le paiement » qui ne mène nulle part.
      checkoutUrl: response.checkout_url?.trim() || null,
      raw: response,
    };
  }

  async verify(transactionId: string): Promise<PaymentVerification> {
    const transaction = await this.fetchTransaction(transactionId);
    const outcome = this.mapStatus(transaction.status);

    return {
      transactionId,
      // `PENDING`, comme tout statut non résolu, n'est jamais un échec.
      outcome: outcome ?? 'pending',
      paidAmountMinor:
        outcome === 'successful' ? this.readPaidAmount(transaction) : 0,
      feeMinor:
        outcome === 'successful'
          ? SasPayHttpClient.minorFromDecimal(transaction.client_fee)
          : 0,
      raw: transaction,
    };
  }

  async parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<WebhookParseResult> {
    const payload = this.parseJson(rawBody);
    const eventType = readHeader(headers, 'x-webhook-event') ?? null;

    const trace = () => ({
      eventId: null,
      eventType,
      payload: payload ?? { raw: rawBody.toString('utf8').slice(0, 1000) },
    });

    /** Émetteur non établi ou contenu inexploitable : le prestataire réessaiera. */
    const rejected = (reason: string): WebhookParseResult => ({
      signatureValid: false,
      reason,
      ...trace(),
    });

    /**
     * Notification authentique, mais sans issue de paiement à appliquer :
     * accusé de réception, et la trace reste dans `payment_events`. Sans cette
     * distinction, le `webhook.test` du tableau de bord et chaque
     * `transaction.created` repartaient en erreur, donc en cinq réessais.
     */
    const ignored = (reason: string): WebhookParseResult => ({
      signatureValid: true,
      outcome: null,
      reason,
      ...trace(),
    });

    // 1. Âge puis signature, sur le corps brut, avant toute lecture du contenu.
    const signature = await this.http.verifyWebhookSignature(rawBody, headers);
    if (!signature.valid) {
      return rejected(signature.reason);
    }

    if (!payload) {
      return rejected('Corps de notification illisible.');
    }

    // 2. Événement effectivement relatif à un encaissement.
    //
    //    SasPay envoie tous les événements abonnés à la même URL : un
    //    `wallet_transfer.completed`, un `settlement.*` ou le `webhook.test`
    //    du tableau de bord arrivent donc ici aussi. Sans ce filtre, chacun
    //    déclencherait un `GET /payments/{id}/verify/` voué à répondre 404.
    //    Refusé proprement, avec un motif lisible dans
    //    `payment_events.error_message`, plutôt que traité à tort.
    const kind = this.readEventKind(payload, eventType);
    if (kind && kind !== 'transaction') {
      return ignored(
        `Événement « ${kind} » hors du flux d'encaissement : enregistré, non traité.`,
      );
    }

    const transactionId = this.extractTransactionId(payload);
    if (!transactionId) {
      return rejected(
        'Notification illisible : aucun identifiant de transaction exploitable.',
      );
    }

    // 3. Statut confirmé par un rappel serveur-à-serveur. La signature prouve
    //    que SasPay a émis ce message, pas que le statut qu'il porte est
    //    encore à jour : seul `verify` fait foi.
    let transaction: SasPayTransaction;
    try {
      transaction = await this.fetchTransaction(transactionId);
    } catch {
      return rejected(
        'Vérification côté prestataire indisponible pour le moment.',
      );
    }

    const outcome = this.mapStatus(transaction.status);
    if (outcome === null) {
      // `transaction.created` arrive en `PENDING` : c'est le cours normal d'un
      // paiement, pas une anomalie. Accusé de réception, et `transaction.success`
      // ou `transaction.failed` tranchera.
      return ignored(
        `Statut non définitif (${transaction.status ?? 'inconnu'}) — en attente de résolution.`,
      );
    }

    const succeeded = outcome === 'successful';

    return {
      signatureValid: true,
      // SasPay ne fournit aucun identifiant d'événement, ni en en-tête ni
      // dans le corps. L'identifiant est donc dérivé de la transaction et de
      // son statut confirmé : deux livraisons du même événement (SasPay en
      // tente jusqu'à cinq) produisent la même valeur, ce que la contrainte
      // d'unicité sur `payment_events.event_id` transforme en idempotence
      // réelle, en base et non en mémoire.
      eventId: `${transactionId}:${transaction.status ?? 'unknown'}`,
      eventType: eventType ?? `payment.${outcome}`,
      transactionId,
      outcome,
      paidAmountMinor: succeeded ? this.readPaidAmount(transaction) : 0,
      feeMinor: succeeded
        ? SasPayHttpClient.minorFromDecimal(transaction.client_fee)
        : 0,
      paymentMethod: transaction.network ? 'mobile_money' : null,
      payload: { notification: payload, verification: transaction },
    };
  }

  /**
   * SasPay n'expose aucune route de remboursement (spécification OpenAPI
   * parcourue endpoint par endpoint). `capabilities.supportsRefund = false`
   * empêche déjà `PaymentsService` d'appeler cette méthode ; elle refuse
   * explicitement plutôt que de prétendre réussir si elle l'était quand même.
   */
  refund(): Promise<RefundResult> {
    return Promise.reject(
      new InvalidProviderResponse(
        this.code,
        'remboursement non supporté par ce prestataire',
      ),
    );
  }

  /**
   * Opérateurs proposables au lecteur : les couples (pays, réseau) ouverts sur
   * ce compte marchand **et** disponibles à l'encaissement.
   *
   * Lu dans `GET /pricing/my-rates/` et non dans `GET /networks/` : ce dernier
   * liste le catalogue de la plateforme entière, réseaux non activés pour ce
   * marchand compris, et proposerait donc des opérateurs qui échoueraient au
   * moment de payer.
   *
   * SasPay couvre plusieurs pays : chaque canal porte le sien, ce qui permet à
   * l'écran de les regrouper et au pilote de router le paiement sans jamais
   * supposer un pays unique.
   */
  async listChannels(): Promise<PaymentChannel[]> {
    const rates = await this.http.fetchRates();

    return rates
      .filter(
        (rate) => rate.payinAvailable && NETWORK_CODE.test(rate.networkCode),
      )
      .map((rate) => ({
        code: rate.networkCode,
        label: rate.networkName,
        country: rate.countryCode,
        countryName: rate.countryName,
        currency: rate.currency,
        otpRequired: rate.otpRequired,
        otpInstructions: rate.otpInstructions,
      }));
  }

  /**
   * Pays du réseau choisi — jamais une constante du déploiement.
   *
   * SasPay exige `country` en plus de `network`, et les deux doivent
   * concorder : `mtn_bj` avec `country: "CG"` n'est pas un paiement congolais,
   * c'est une demande incohérente que SasPay refuse. Comme un même marchand
   * peut servir plusieurs pays, le pays se déduit du réseau.
   *
   * Un réseau absent de la grille n'est pas ouvert sur ce compte : la demande
   * est refusée ici, avant tout appel, plutôt qu'envoyée pour être rejetée.
   *
   * Le repli `country` de la configuration ne sert que si la grille est
   * illisible — sans lui, une panne de `my-rates` bloquerait tout encaissement.
   */
  private async resolveCountry(network: string): Promise<string> {
    let rates: Awaited<ReturnType<SasPayHttpClient['fetchRates']>> = [];
    try {
      rates = await this.http.fetchRates();
    } catch {
      rates = [];
    }

    const rate = rates.find((candidate) => candidate.networkCode === network);

    if (rate) {
      if (!rate.payinAvailable) {
        throw rejection(this.code, 'ERR_INVALID_METHOD');
      }
      return rate.countryCode;
    }

    if (rates.length > 0) {
      // La grille a bien été lue, et ce réseau n'y est pas : il n'est pas
      // ouvert sur ce compte.
      throw rejection(this.code, 'ERR_INVALID_METHOD');
    }

    const fallback = await this.http.fallbackCountry();
    if (!fallback) {
      throw rejection(this.code, 'ERR_INVALID_COUNTRY');
    }
    this.logger.warn(
      JSON.stringify({
        event: 'payment.country_fallback',
        provider: this.code,
        network,
        country: fallback,
      }),
    );
    return fallback;
  }

  /**
   * Sonde `GET /pricing/my-rates/` : route authentifiée et sans effet de bord,
   * elle confirme la clé API et le rattachement du marchand d'un seul appel.
   */
  async testConnection(): Promise<ConnectionTestResult> {
    try {
      await this.http.get<unknown>('pricing.my-rates', '/pricing/my-rates/');
      return { ok: true, detail: 'Connexion réussie.' };
    } catch (error) {
      return {
        ok: false,
        detail: `Échec — Cause : ${safeErrorDetail(error)}`,
      };
    }
  }

  private async fetchTransaction(
    transactionId: string,
  ): Promise<SasPayTransaction> {
    return this.http.get<SasPayTransaction>(
      'payin.verify',
      `/payments/${encodeURIComponent(transactionId)}/verify/`,
    );
  }

  /**
   * `SUCCESS` seul vaut succès. `CANCELLED` est documenté comme « jamais
   * atteint sur ce flux actuellement » : il est reconnu, traité comme un état
   * terminal non réussi, mais jamais supposé atteignable.
   */
  private mapStatus(status: string | undefined): PaymentOutcome | null {
    switch (SasPayHttpClient.readStatus(status)) {
      case 'SUCCESS':
        return 'successful';
      case 'FAILED':
        return 'failed';
      case 'CANCELLED':
        return 'cancelled';
      default:
        return null;
    }
  }

  /**
   * Montant à comparer au total de la commande : `requested_amount`, le
   * montant que GeBook a demandé et que SasPay confirme réglé.
   *
   * Ni `debited_amount` ni `net_amount` ne conviennent ici, et c'est délibéré :
   * tous deux varient selon `fee_charge_mode` (en `ADD_ON` le payeur débourse
   * `amount + frais`, en `DEDUCTED` le marchand reçoit `amount − frais`). Les
   * utiliser ferait échouer le contrôle d'écart de `PaymentWebhookService`
   * sur un paiement parfaitement valide. Les deux champs restent enregistrés
   * dans `payment_events.payload` pour la comptabilité, et `client_fee`
   * alimente `payments.provider_fee` — rien n'est perdu.
   */
  private readPaidAmount(transaction: SasPayTransaction): number {
    return SasPayHttpClient.minorFromDecimal(transaction.requested_amount);
  }

  /**
   * Identifiant de transaction porté par la notification. SasPay documente
   * `data.id` sans affirmer qu'il s'agit du `payment_id` attendu par
   * `verify` : plusieurs noms plausibles sont donc essayés, et si aucun ne
   * désigne une transaction réelle, `verify` répond 404 et la notification est
   * refusée avec un motif journalisé. Jamais un succès fabriqué.
   */
  private extractTransactionId(
    payload: Record<string, unknown>,
  ): string | null {
    const data = payload.data;
    const scopes: Record<string, unknown>[] = [
      ...(data && typeof data === 'object'
        ? [data as Record<string, unknown>]
        : []),
      payload,
    ];

    for (const scope of scopes) {
      for (const key of ['id', 'transaction_id', 'payment_id']) {
        const value = scope[key];
        if (typeof value === 'string' && value.trim() !== '') {
          return value.trim();
        }
      }
    }
    return null;
  }

  /**
   * Famille de l'événement (`transaction`, `wallet_transfer`, `settlement`,
   * `webhook`…), lue dans l'en-tête `X-Webhook-Event` puis, à défaut, dans le
   * champ `event` du corps — les deux sont documentés et portent la même
   * valeur. `null` si aucun des deux n'est exploitable : le filtre laisse
   * alors passer, et c'est l'absence d'identifiant de transaction ou le 404 de
   * `verify` qui tranchera.
   */
  private readEventKind(
    payload: Record<string, unknown>,
    headerEvent: string | null,
  ): string | null {
    const event =
      headerEvent?.trim() ||
      (typeof payload.event === 'string' ? payload.event.trim() : '');
    if (!event) return null;
    const [family] = event.split('.');
    return family || null;
  }

  private validatePhone(phone: string | undefined): string {
    if (!phone) throw rejection(this.code, 'ERR_INVALID_PHONE_NUMBER');
    const digits = normalizePhoneDigits(phone);
    if (!INTERNATIONAL_PHONE.test(digits)) {
      throw rejection(this.code, 'ERR_INVALID_PHONE_NUMBER');
    }
    return digits;
  }

  /**
   * SasPay exige `email`, `first_name`, `last_name` et `phone`. Un nom absent
   * n'est jamais remplacé par un substitut fabriqué (« Client », le prénom
   * recopié…) : la demande est refusée avec un message qui dit quoi faire,
   * parce qu'un faux nom sur une transaction financière se retrouve ensuite
   * dans un rapprochement bancaire.
   */
  private buildCustomer(
    request: PaymentInitRequest,
    phone: string,
  ): Record<string, string> {
    const firstName = request.customerFirstName?.trim();
    const lastName = request.customerLastName?.trim();

    if (!firstName || !lastName) {
      throw rejection(this.code, 'ERR_INVALID_CUSTOMER');
    }

    return {
      email: request.customerEmail,
      first_name: firstName,
      last_name: lastName,
      // Format international attendu par SasPay, avec le « + ».
      phone: `+${phone}`,
    };
  }

  private sanitizeText(value: string): string {
    return value.replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 100);
  }

  private parseJson(rawBody: Buffer): Record<string, unknown> | null {
    try {
      const parsed: unknown = JSON.parse(rawBody.toString('utf8'));
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
}

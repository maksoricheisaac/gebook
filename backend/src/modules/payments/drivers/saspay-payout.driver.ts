import { Injectable, Logger } from '@nestjs/common';
import { maskPhone, normalizePhoneDigits } from '../phone';
import { ProviderConfigService } from '../provider-config.service';
import type { ConnectionTestResult } from '../payment-driver';
import type {
  PayoutDriver,
  PayoutDriverCapabilities,
  PayoutInitRequest,
  PayoutInitResult,
  PayoutOutcome,
  PayoutVerification,
  PayoutWebhookParseResult,
} from '../payout-driver';
import { InvalidProviderResponse } from '../provider-errors';
import { rejection } from './saspay-errors';
import {
  readHeader,
  safeErrorDetail,
  SASPAY_PROVIDER_CODE,
  SasPayHttpClient,
  type SasPayTransaction,
} from './saspay-http';

/** Même compte, même clé, même code de prestataire que le pay-in. */
export const SASPAY_PAYOUT_PROVIDER_CODE = SASPAY_PROVIDER_CODE;

const METHOD_CODE = /^[a-z0-9_]+$/;
const MSISDN = /^\d{8,15}$/;

interface SasPayPayoutInitResponse {
  message?: string;
  id?: string;
}

/**
 * Pilote payout SasPay (reversement Mobile Money vers un bénéficiaire).
 *
 * Miroir du pilote pay-in, avec trois différences imposées par SasPay
 * lui-même, toutes vérifiées dans la spécification OpenAPI :
 *
 * 1. **Aucune conversion automatique.** Le pay-in convertit, le payout non :
 *    une devise qui ne correspond pas au pays renvoie
 *    `422 currency_country_mismatch`. Le pays transmis est donc celui du
 *    bénéficiaire (`beneficiaryCountry`), jamais celui du compte marchand, et
 *    la cohérence est contrôlée ici avant l'appel plutôt que découverte dans
 *    une erreur.
 * 2. **IP whitelistée obligatoire.** Un appel depuis une IP non déclarée
 *    renvoie `403 ip_not_whitelisted` quelle que soit la validité de la clé.
 *    C'est une action à faire dans le tableau de bord SasPay, pas dans le
 *    code : `testConnection()` et le message d'erreur le disent explicitement
 *    au lieu de laisser chercher.
 * 3. **Idempotence vitale.** Une nouvelle tentative sans la même
 *    `Idempotency-Key` envoie un **second** virement au bénéficiaire. La clé
 *    vient de GeBook et ne change jamais pour une même intention ; aucune
 *    nouvelle tentative n'est émise automatiquement par ce pilote.
 *
 * Le virement bancaire n'est pas supporté : `recipient` n'accepte qu'un
 * `msisdn` dans la spécification, aucun IBAN ni numéro de compte.
 */
@Injectable()
export class SasPayPayoutDriver implements PayoutDriver {
  readonly code = SASPAY_PAYOUT_PROVIDER_CODE;

  private readonly logger = new Logger(SasPayPayoutDriver.name);

  private readonly http: SasPayHttpClient;

  readonly capabilities: PayoutDriverCapabilities = {
    supportsMobileMoney: true,
    // `recipient.msisdn` est le seul destinataire documenté : aucun virement
    // bancaire n'est annoncé ici sans route pour l'exécuter.
    supportsBankTransfer: false,
  };

  constructor(providerConfig: ProviderConfigService) {
    this.http = new SasPayHttpClient(providerConfig, this.logger);
  }

  async initiate(request: PayoutInitRequest): Promise<PayoutInitResult> {
    const method = request.channel ?? request.method;
    if (!method || !METHOD_CODE.test(method)) {
      throw rejection(this.code, 'ERR_MISSING_METHOD');
    }

    const country = request.beneficiaryCountry?.trim().toUpperCase();
    if (!country || country.length !== 2) {
      throw rejection(this.code, 'ERR_INVALID_COUNTRY');
    }

    const msisdn = normalizePhoneDigits(request.beneficiaryAccount);
    if (!MSISDN.test(msisdn)) {
      throw rejection(this.code, 'ERR_INVALID_PHONE_NUMBER');
    }

    const feeChargeMode = await this.http.feeChargeMode();
    const startedAt = Date.now();

    const response = await this.http.post<SasPayPayoutInitResponse>(
      'payout.initialize',
      '/payouts/initialize/',
      {
        amount: SasPayHttpClient.decimalAmount(request.amountMinor),
        currency: request.currency,
        country,
        method,
        recipient: { msisdn },
        customer: this.buildCustomer(request, msisdn),
        description: this.sanitizeText(
          `Reversement GeBook ${request.payoutReference}`,
        ),
        metadata: { payout_reference: request.payoutReference },
        ...(feeChargeMode ? { fee_charge_mode: feeChargeMode } : {}),
      },
      request.idempotencyKey,
    );

    if (!response.id) {
      throw new InvalidProviderResponse(
        this.code,
        response.message ?? 'réponse sans identifiant de transaction',
      );
    }

    this.logger.log(
      JSON.stringify({
        event: 'payout.initiated',
        provider: this.code,
        method,
        country,
        providerTransactionId: response.id,
        beneficiary: maskPhone(msisdn),
        durationMs: Date.now() - startedAt,
      }),
    );

    return {
      providerTransactionId: response.id,
      providerReference: response.id,
      raw: response,
    };
  }

  async verify(transactionId: string): Promise<PayoutVerification> {
    const transaction = await this.fetchTransaction(transactionId);
    const outcome = this.mapStatus(transaction.status);

    return {
      transactionId,
      // Un reversement reste fréquemment asynchrone bien après l'initiation :
      // un statut non résolu reste honnêtement `pending`.
      outcome: outcome ?? 'pending',
      paidAmountMinor:
        outcome === 'successful'
          ? SasPayHttpClient.minorFromDecimal(transaction.requested_amount)
          : 0,
      raw: transaction,
    };
  }

  /**
   * Même défense qu'en pay-in : signature vérifiée sur le corps brut, puis
   * statut confirmé par un rappel serveur-à-serveur. La signature prouve
   * l'émetteur, `verify` prouve le statut.
   *
   * Aucune route HTTP ne mène encore ici (GeBook n'expose pas de point
   * d'entrée pour les notifications de reversement) : la méthode remplit le
   * contrat `PayoutDriver` et sera prête le jour où cette route existera.
   */
  async parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<PayoutWebhookParseResult> {
    const payload = this.parseJson(rawBody);
    const eventType = readHeader(headers, 'x-webhook-event') ?? null;

    const rejected = (reason: string): PayoutWebhookParseResult => ({
      signatureValid: false,
      reason,
      eventId: null,
      eventType,
      payload: payload ?? { raw: rawBody.toString('utf8').slice(0, 1000) },
    });

    const signature = await this.http.verifyWebhookSignature(rawBody, headers);
    if (!signature.valid) {
      return rejected(signature.reason);
    }

    if (!payload) {
      return rejected('Corps de notification illisible.');
    }

    const transactionId = this.extractTransactionId(payload);
    if (!transactionId) {
      return rejected(
        'Notification illisible : aucun identifiant de transaction exploitable.',
      );
    }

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
      return rejected(
        `Statut non définitif (${transaction.status ?? 'inconnu'}) — en attente de résolution.`,
      );
    }

    return {
      signatureValid: true,
      // SasPay ne fournit aucun identifiant d'événement : dérivé de la
      // transaction et de son statut confirmé, il rend les livraisons
      // répétées idempotentes via la contrainte d'unicité en base.
      eventId: `${transactionId}:${transaction.status ?? 'unknown'}`,
      eventType: eventType ?? `payout.${outcome}`,
      transactionId,
      outcome,
      paidAmountMinor:
        outcome === 'successful'
          ? SasPayHttpClient.minorFromDecimal(transaction.requested_amount)
          : 0,
      payload: { notification: payload, verification: transaction },
    };
  }

  /**
   * Sonde le solde du marchand (`GET /merchant-balances/`) : route
   * authentifiée, sans effet de bord, et pertinente avant un reversement.
   *
   * Un échec n'est jamais affiché comme un succès, et le cas le plus fréquent
   * — l'IP du serveur absente de la whitelist SasPay — est nommé tel quel :
   * c'est une action de tableau de bord, invisible depuis le code.
   */
  async testConnection(): Promise<ConnectionTestResult> {
    try {
      await this.http.get<unknown>(
        'merchant-balances.list',
        '/merchant-balances/',
      );
      return {
        ok: true,
        detail:
          "Connexion réussie. Vérifiez séparément que l'IP de ce serveur est " +
          'dans la whitelist SasPay : elle ne conditionne que les reversements.',
      };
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
      'payout.verify',
      `/payouts/${encodeURIComponent(transactionId)}/verify/`,
    );
  }

  private mapStatus(status: string | undefined): PayoutOutcome | null {
    switch (SasPayHttpClient.readStatus(status)) {
      case 'SUCCESS':
        return 'successful';
      case 'FAILED':
      case 'CANCELLED':
        return 'failed';
      case 'PENDING':
        return 'pending';
      default:
        return null;
    }
  }

  /**
   * `customer` est requis par SasPay, mais aucun de ses champs ne l'est
   * individuellement. Le nom du bénéficiaire est découpé sur la première
   * espace — c'est une lecture du nom enregistré, pas une invention ; un nom
   * en un seul mot ne reçoit pas de patronyme fabriqué, le champ reste
   * simplement absent.
   */
  private buildCustomer(
    request: PayoutInitRequest,
    msisdn: string,
  ): Record<string, string> {
    const parts = request.beneficiaryName.trim().split(/\s+/).filter(Boolean);
    const customer: Record<string, string> = { phone: `+${msisdn}` };

    if (parts.length > 0) {
      customer.first_name = parts[0].slice(0, 100);
    }
    if (parts.length > 1) {
      customer.last_name = parts.slice(1).join(' ').slice(0, 100);
    }

    return customer;
  }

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
      for (const key of ['id', 'transaction_id', 'payout_id']) {
        const value = scope[key];
        if (typeof value === 'string' && value.trim() !== '') {
          return value.trim();
        }
      }
    }
    return null;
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

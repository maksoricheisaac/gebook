import { createHmac, timingSafeEqual } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import { toMinorUnits } from '../money';
import type { ProviderConfigService } from '../provider-config.service';
import {
  InvalidProviderResponse,
  MissingProviderCredentialError,
  PaymentRejectedByProvider,
  ProviderTimeout,
  ProviderUnavailable,
} from '../provider-errors';
import { sasPayFailure } from './saspay-errors';

/** Un seul code de prestataire : pay-in et payout partagent le compte SasPay. */
export const SASPAY_PROVIDER_CODE = 'saspay';

export const SASPAY_DEFAULT_API_URL = 'https://api.saspay.me/api/v1';

const REQUEST_TIMEOUT_MS = 15000;

/** Tolérance d'horloge imposée par la documentation SasPay : 300 secondes. */
export const WEBHOOK_MAX_AGE_SECONDS = 300;

/** `SUCCESS` seul autorise une livraison (documentation SasPay, §4). */
export type SasPayStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';

/** Durée de vie du cache des tarifs : assez courte pour suivre une ouverture de
 * pays, assez longue pour ne pas appeler SasPay à chaque paiement. */
const RATES_TTL_MS = 5 * 60 * 1000;

/**
 * Un couple (pays, réseau) tel que `GET /pricing/my-rates/` le décrit, ramené
 * au vocabulaire de GeBook.
 */
export interface SasPayRate {
  networkCode: string;
  networkName: string;
  /** ISO 3166-1 alpha-2, ex. `CG`. */
  countryCode: string;
  countryName: string;
  currency: string;
  payinAvailable: boolean;
  payoutAvailable: boolean;
  /** Le réseau exige un code généré par le client **avant** le paiement. */
  otpRequired: boolean;
  /** Marche à suivre pour obtenir ce code, telle que SasPay la rédige. */
  otpInstructions: string;
}

/** Forme brute de `GET /pricing/my-rates/`, reprise de la spécification. */
interface SasPayRateResponse {
  country_code?: string;
  country_name?: string;
  currency?: string;
  network_code?: string;
  network_name?: string;
  payin?: {
    available?: boolean;
    otp_required?: boolean;
    otp_instructions?: string;
  };
  payout?: { available?: boolean };
}

/**
 * Cache partagé par toutes les instances du client : la grille tarifaire
 * appartient au compte marchand, pas à un pilote. Le pilote pay-in et le pilote
 * payout parlent au même compte et profitent donc du même cache.
 */
let ratesCache: { rates: SasPayRate[]; fetchedAt: number } | null = null;

/**
 * Transaction SasPay telle que la renvoient `GET /payments/{id}/verify/` et
 * `GET /payouts/{id}/verify/` — champs repris de l'exemple de réponse de la
 * spécification OpenAPI, aucun deviné.
 */
export interface SasPayTransaction {
  id?: string;
  reference?: string;
  status?: string;
  requested_amount?: string;
  debited_amount?: string;
  net_amount?: string;
  client_fee?: string;
  currency?: string;
  network?: string;
  external_reference?: string;
  message?: string;
}

/**
 * Client HTTP SasPay, partagé par le pilote pay-in et le pilote payout.
 *
 * Mutualisé parce que les deux pilotes parlent au même compte, avec la même
 * clé, la même enveloppe de réponse et la même politique de nouvelle
 * tentative — la dupliquer deux fois, c'est se garantir qu'une correction de
 * sécurité n'en touchera qu'une moitié.
 *
 * Trois règles non négociables, toutes trois tirées de la documentation
 * SasPay :
 *
 * 1. **Aucune nouvelle tentative automatique.** Rejouer une initiation dont
 *    la réponse a été perdue peut débiter deux fois le lecteur. Un timeout ou
 *    une 5xx lève une erreur d'issue *incertaine* que le service traite en
 *    interrogeant le statut, jamais en réémettant.
 * 2. **`Idempotency-Key` sur toute route qui déplace de l'argent.** La clé
 *    vient de GeBook (`payments.idempotency_key`), elle est donc identique
 *    d'une tentative réseau à l'autre pour une même intention.
 * 3. **Rien de sensible dans les journaux** : ni `Authorization`, ni le corps
 *    envoyé (il porte le numéro de téléphone et l'e-mail du lecteur), ni le
 *    corps reçu.
 */
export class SasPayHttpClient {
  constructor(
    private readonly providerConfig: ProviderConfigService,
    private readonly logger: Logger,
  ) {}

  async apiUrl(): Promise<string> {
    const configured = await this.providerConfig.getOptional(
      SASPAY_PROVIDER_CODE,
      'apiUrl',
    );
    return (configured ?? SASPAY_DEFAULT_API_URL).replace(/\/+$/, '');
  }

  async apiKey(): Promise<string> {
    return this.providerConfig.get(SASPAY_PROVIDER_CODE, 'apiKey');
  }

  async webhookSecret(): Promise<string> {
    return this.providerConfig.get(SASPAY_PROVIDER_CODE, 'webhookSecret');
  }

  /**
   * Pays ISO-2 de **repli**, quand le couple (pays, réseau) n'a pas pu être lu
   * chez SasPay. Facultatif : le pays d'un paiement est celui du réseau choisi,
   * pas une constante du déploiement — voir `fetchRates()`.
   */
  async fallbackCountry(): Promise<string | undefined> {
    const value = await this.providerConfig.getOptional(
      SASPAY_PROVIDER_CODE,
      'country',
    );
    return value?.trim().toUpperCase() || undefined;
  }

  /**
   * Couples (pays, réseau) réellement ouverts sur **ce** compte marchand, lus
   * dans `GET /pricing/my-rates/`.
   *
   * C'est la seule source qui dise à la fois quel réseau est disponible, dans
   * quel pays, dans quelle devise, et s'il exige un code OTP avant paiement.
   * `GET /networks/` ne convient pas : il liste le catalogue de la plateforme
   * entière, réseaux non activés pour ce marchand compris — proposer au lecteur
   * un opérateur qui échouera au moment de payer.
   *
   * SasPay couvre plusieurs pays (Bénin, Congo, Côte d'Ivoire, Sénégal…) et un
   * même marchand peut en servir plusieurs : le pays accompagne donc chaque
   * réseau, il n'est jamais supposé.
   *
   * Mise en cache courte, pour ne pas interroger SasPay à chaque paiement — ces
   * tarifs changent rarement. En cas d'échec de rafraîchissement, la **dernière
   * valeur connue est conservée même périmée** : préférer une grille d'hier à
   * l'impossibilité d'encaisser.
   */
  async fetchRates(): Promise<SasPayRate[]> {
    const now = Date.now();
    if (ratesCache && now - ratesCache.fetchedAt < RATES_TTL_MS) {
      return ratesCache.rates;
    }

    let payload: SasPayRateResponse[];
    try {
      payload = await this.get<SasPayRateResponse[]>(
        'pricing.my-rates',
        '/pricing/my-rates/',
      );
    } catch (error) {
      if (ratesCache) {
        this.logger.warn(
          JSON.stringify({
            event: 'saspay.rates_stale',
            ageMs: now - ratesCache.fetchedAt,
            error: error instanceof Error ? error.name : 'unknown',
          }),
        );
        return ratesCache.rates;
      }
      throw error;
    }

    const rates = (Array.isArray(payload) ? payload : [])
      .filter(
        (rate): rate is SasPayRateResponse =>
          typeof rate?.network_code === 'string' &&
          typeof rate?.country_code === 'string',
      )
      .map((rate) => ({
        networkCode: rate.network_code!.trim(),
        networkName: rate.network_name?.trim() || rate.network_code!.trim(),
        countryCode: rate.country_code!.trim().toUpperCase(),
        countryName: rate.country_name?.trim() || '',
        currency: rate.currency?.trim().toUpperCase() || '',
        // `available` absent est traité comme indisponible : annoncer un canal
        // qui n'existe peut-être pas est pire que d'en proposer un de moins.
        payinAvailable: rate.payin?.available === true,
        payoutAvailable: rate.payout?.available === true,
        otpRequired: rate.payin?.otp_required === true,
        otpInstructions: rate.payin?.otp_instructions?.trim() || '',
      }));

    ratesCache = { rates, fetchedAt: now };
    return rates;
  }

  /** Vide le cache des tarifs — réservé aux tests. */
  static resetRatesCache(): void {
    ratesCache = null;
  }

  async defaultNetwork(): Promise<string | undefined> {
    return this.providerConfig.getOptional(SASPAY_PROVIDER_CODE, 'network');
  }

  /**
   * `ADD_ON` (le payeur paie les frais en plus) ou `DEDUCTED` (prélevés sur le
   * montant). Omis par défaut : SasPay applique alors la configuration du
   * marchand, et choisir à sa place qui supporte les frais serait une décision
   * commerciale prise dans du code.
   */
  async feeChargeMode(): Promise<'ADD_ON' | 'DEDUCTED' | undefined> {
    const raw = await this.providerConfig.getOptional(
      SASPAY_PROVIDER_CODE,
      'feeChargeMode',
    );
    const value = raw?.trim().toUpperCase();
    return value === 'ADD_ON' || value === 'DEDUCTED' ? value : undefined;
  }

  /** Montants : chaînes décimales (`"2500.00"`), jamais de flottant. */
  static decimalAmount(amountMinor: number): string {
    return new Prisma.Decimal(amountMinor).div(100).toFixed(2);
  }

  /** Lit une chaîne décimale SasPay en unités mineures entières. */
  static minorFromDecimal(value: string | undefined): number {
    if (typeof value !== 'string' || value.trim() === '') return 0;
    try {
      return toMinorUnits(new Prisma.Decimal(value));
    } catch {
      return 0;
    }
  }

  /**
   * Statuts documentés par SasPay. `CANCELLED` est reconnu mais la
   * documentation précise qu'il n'est « jamais atteint sur ce flux
   * actuellement » : il est donc traité comme un état terminal non réussi,
   * sans jamais être supposé atteignable.
   */
  static readStatus(status: string | undefined): SasPayStatus | null {
    switch (status?.trim().toUpperCase()) {
      case 'PENDING':
        return 'PENDING';
      case 'SUCCESS':
        return 'SUCCESS';
      case 'FAILED':
        return 'FAILED';
      case 'CANCELLED':
        return 'CANCELLED';
      default:
        return null;
    }
  }

  /**
   * Vérifie une notification SasPay : âge d'abord, signature ensuite, sur le
   * **corps brut**.
   *
   * L'ordre compte : contrôler l'horodatage avant la signature évite de
   * recalculer un HMAC sur un message qu'on va de toute façon refuser, et
   * ferme la fenêtre de rejeu (une notification authentique capturée puis
   * renvoyée des heures plus tard garde une signature valide — seul
   * l'horodatage la démasque).
   *
   * La comparaison est en temps constant : un `===` sur une signature laisse
   * fuir, par son temps de réponse, le nombre d'octets corrects devinés.
   */
  async verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
    now: () => number = Date.now,
  ): Promise<{ valid: true } | { valid: false; reason: string }> {
    const signature = readHeader(headers, 'x-webhook-signature');
    const timestamp = readHeader(headers, 'x-webhook-timestamp');

    if (!signature || !timestamp) {
      return {
        valid: false,
        reason: 'Notification non signée (en-têtes SasPay absents).',
      };
    }

    const sentAt = Number.parseInt(timestamp, 10);
    if (!Number.isFinite(sentAt)) {
      return { valid: false, reason: 'Horodatage de notification illisible.' };
    }

    const ageSeconds = Math.abs(now() / 1000 - sentAt);
    if (ageSeconds > WEBHOOK_MAX_AGE_SECONDS) {
      return {
        valid: false,
        reason: `Notification trop ancienne (${Math.round(ageSeconds)} s, limite ${WEBHOOK_MAX_AGE_SECONDS} s).`,
      };
    }

    let secret: string;
    try {
      secret = await this.webhookSecret();
    } catch {
      return {
        valid: false,
        reason: 'Secret de signature SasPay absent de la configuration.',
      };
    }

    // Message signé : `{timestamp}.{corps brut}`. Les octets reçus sont
    // concaténés tels quels — `JSON.parse` puis `JSON.stringify` ne redonne
    // pas octet pour octet ce que SasPay a signé.
    const signed = Buffer.concat([Buffer.from(`${timestamp}.`), rawBody]);
    const expected = createHmac('sha256', secret).update(signed).digest('hex');

    const received = Buffer.from(signature.trim().toLowerCase(), 'utf8');
    const computed = Buffer.from(expected, 'utf8');

    if (
      received.length !== computed.length ||
      !timingSafeEqual(received, computed)
    ) {
      return { valid: false, reason: 'Signature de notification invalide.' };
    }

    return { valid: true };
  }

  async post<T>(
    operation: string,
    path: string,
    body: Record<string, unknown>,
    idempotencyKey?: string,
  ): Promise<T> {
    return this.request<T>(operation, path, {
      method: 'POST',
      body: JSON.stringify(body),
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  async get<T>(operation: string, path: string): Promise<T> {
    return this.request<T>(operation, path, { method: 'GET' });
  }

  private async request<T>(
    operation: string,
    path: string,
    init: { method: string; body?: string; idempotencyKey?: string },
  ): Promise<T> {
    // Identifiants résolus AVANT le `try` : sinon une clé absente
    // (`MissingProviderCredentialError`) serait levée à l'intérieur et
    // ressortirait en « prestataire indisponible », envoyant chercher une
    // panne réseau là où il manque seulement une ligne de configuration.
    const baseUrl = await this.apiUrl();
    const apiKey = await this.apiKey();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const startedAt = Date.now();

    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method: init.method,
        body: init.body,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...(init.idempotencyKey
            ? { 'Idempotency-Key': init.idempotencyKey }
            : {}),
        },
        signal: controller.signal,
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'AbortError';
      this.logFailure(operation, startedAt, timedOut ? 'TIMEOUT' : 'NETWORK');
      if (timedOut) throw new ProviderTimeout(SASPAY_PROVIDER_CODE);
      throw new ProviderUnavailable(SASPAY_PROVIDER_CODE, error);
    } finally {
      clearTimeout(timeout);
    }

    let parsed: unknown = null;
    let jsonError = false;
    try {
      parsed = await response.json();
    } catch {
      jsonError = true;
    }

    if (!response.ok) {
      const failure = sasPayFailure(
        SASPAY_PROVIDER_CODE,
        response.status,
        parsed,
      );
      this.logFailure(
        operation,
        startedAt,
        failure instanceof PaymentRejectedByProvider
          ? failure.code
          : `HTTP_${response.status}`,
        response.status,
      );
      throw failure;
    }

    if (jsonError) {
      this.logFailure(operation, startedAt, 'INVALID_JSON', response.status);
      throw new InvalidProviderResponse(
        SASPAY_PROVIDER_CODE,
        'corps de réponse non JSON',
      );
    }

    // HTTP 2xx ne vaut pas succès métier : l'enveloppe SasPay porte
    // `{"success": false, "error": {...}}` sur une erreur métier.
    if (typeof parsed === 'object' && parsed !== null) {
      const envelope = parsed as {
        success?: unknown;
        error?: unknown;
        data?: unknown;
      };
      if (envelope.success === false) {
        const failure = sasPayFailure(
          SASPAY_PROVIDER_CODE,
          response.status,
          envelope.error ?? parsed,
        );
        this.logFailure(
          operation,
          startedAt,
          failure instanceof PaymentRejectedByProvider
            ? failure.code
            : 'SUCCESS_FALSE',
          response.status,
        );
        throw failure;
      }
      // Enveloppe de succès documentée : `{"success": true, "data": {...}}`.
      // Certaines réponses renvoient l'objet à plat : les deux formes sont
      // acceptées, sans jamais supposer laquelle arrive.
      if (envelope.success === true && envelope.data !== undefined) {
        parsed = envelope.data;
      }
    }

    this.logger.debug(
      JSON.stringify({
        event: 'saspay.http',
        operation,
        httpStatus: response.status,
        durationMs: Date.now() - startedAt,
      }),
    );

    return parsed as T;
  }

  private logFailure(
    operation: string,
    startedAt: number,
    errorCode: string,
    httpStatus?: number,
  ): void {
    this.logger.warn(
      JSON.stringify({
        event: 'saspay.error',
        operation,
        httpStatus,
        errorCode,
        durationMs: Date.now() - startedAt,
      }),
    );
  }
}

export function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return value;
}

/** Message affichable pour le bouton « Tester la connexion » du Superadmin. */
export function safeErrorDetail(error: unknown): string {
  // Nommé en premier : c'est le cas le plus fréquent devant le bouton « Tester
  // la connexion », et le seul que le Superadmin puisse corriger lui-même.
  if (error instanceof MissingProviderCredentialError)
    return 'un identifiant obligatoire est absent de la configuration.';
  if (error instanceof PaymentRejectedByProvider) return error.userMessage;
  if (error instanceof ProviderTimeout)
    return 'le prestataire a mis trop de temps à répondre.';
  if (error instanceof ProviderUnavailable)
    return 'le prestataire est indisponible.';
  if (error instanceof InvalidProviderResponse)
    return 'réponse inattendue du prestataire.';
  return 'configuration ou réseau invalide.';
}

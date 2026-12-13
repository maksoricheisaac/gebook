import { createHmac } from 'node:crypto';
import { PaymentRejectedByProvider } from '../provider-errors';
import { SasPayHttpClient } from './saspay-http';
import { SasPayPaymentDriver } from './saspay-payment.driver';
import { fakeProviderConfig } from './test-support/fake-provider-config';

const WEBHOOK_SECRET = 'whsec-de-test';

const ENV: Record<string, string> = {
  SASPAY_API_URL: 'https://saspay.test/api/v1',
  SASPAY_API_KEY: 'sk_test_de-test',
  SASPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
  SASPAY_COUNTRY: 'CG',
};

function driver(
  env: Record<string, string | undefined> = ENV,
): SasPayPaymentDriver {
  return new SasPayPaymentDriver(fakeProviderConfig(env));
}

/** `RequestInit.body` est un `BodyInit` ; ces pilotes n'y mettent que du JSON. */
type RequestInitWithBody = Omit<RequestInit, 'body'> & { body?: string };

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

/**
 * Grille `GET /pricing/my-rates/` telle que SasPay la renvoie : un objet par
 * couple (pays, réseau). Volontairement multi-pays — c'est ce qui permet de
 * prouver que le pays envoyé suit le réseau choisi et non la configuration.
 */
const RATES = [
  {
    country_code: 'CG',
    country_name: 'Congo',
    currency: 'XAF',
    network_code: 'mtn_cg',
    network_name: 'MTN Mobile Money',
    payin: { available: true, otp_required: false },
    payout: { available: true },
  },
  {
    country_code: 'BJ',
    country_name: 'Bénin',
    currency: 'XOF',
    network_code: 'mtn_bj',
    network_name: 'MTN Bénin',
    payin: { available: true, otp_required: false },
    payout: { available: true },
  },
  {
    country_code: 'SN',
    country_name: 'Sénégal',
    currency: 'XOF',
    network_code: 'wave_sn',
    network_name: 'Wave',
    payin: {
      available: true,
      otp_required: true,
      otp_instructions: 'Composez #144# puis choisissez « Paiement ».',
    },
    payout: { available: false },
  },
  {
    country_code: 'CI',
    country_name: "Côte d'Ivoire",
    currency: 'XOF',
    network_code: 'moov_ci',
    network_name: 'Moov Money',
    // Ouvert au payout seulement : ne doit jamais être proposé à l'encaissement.
    payin: { available: false },
    payout: { available: true },
  },
];

/**
 * Sert la grille tarifaire sur `/pricing/my-rates/` et `response` partout
 * ailleurs. Sans cela, le premier `fetch` d'un `initialize()` serait celui
 * des tarifs et chaque test lirait la mauvaise requête.
 */
function mockFetch(response: Response): jest.SpyInstance {
  return jest
    .spyOn(global, 'fetch')
    .mockImplementation((input: RequestInfo | URL) =>
      Promise.resolve(
        requestUrl(input).includes('/pricing/my-rates/')
          ? jsonResponse(RATES)
          : response,
      ),
    );
}

/** Ces pilotes n'appellent `fetch` qu'avec une URL en chaîne. */
function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

/** Les appels enregistrés, typés : `mock.calls` est un tableau de `any`. */
function fetchCalls(spy: jest.SpyInstance): [string, RequestInitWithBody][] {
  return spy.mock.calls as [string, RequestInitWithBody][];
}

/** Les appels à la route d'encaissement, repérés par leur route. */
function softPayCalls(spy: jest.SpyInstance): [string, RequestInitWithBody][] {
  return fetchCalls(spy).filter(([url]) => url.endsWith('/payments/softpay/'));
}

/** La requête d'encaissement, repérée par sa route plutôt que par son rang. */
function softPayCall(spy: jest.SpyInstance): [string, RequestInitWithBody] {
  const call = softPayCalls(spy)[0];
  if (!call) {
    throw new Error('aucun appel à /payments/softpay/');
  }
  return call;
}

/** Requête d'initialisation minimale et valide, surchargée au cas par cas. */
function initRequest(overrides: Record<string, unknown> = {}) {
  return {
    idempotencyKey: 'gb-tx-1',
    orderNumber: 'GB-20261210-ABCDEF',
    amountMinor: 250000,
    currency: 'XOF',
    customerEmail: 'lecteur@example.test',
    returnUrl: 'https://gebook.test/paiement/GB-20261210-ABCDEF',
    customerPhone: '+242066600000',
    customerFirstName: 'Awa',
    customerLastName: 'Sossou',
    channel: 'mtn_cg',
    ...overrides,
  } as Parameters<SasPayPaymentDriver['initialize']>[0];
}

/** Transaction telle que la renvoie `GET /payments/{id}/verify/`. */
function transaction(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tx-1',
    reference: 'TXN-20261210-000512',
    status: 'SUCCESS',
    requested_amount: '2500.00',
    debited_amount: '2537.50',
    net_amount: '2500.00',
    client_fee: '37.50',
    currency: 'XOF',
    network: 'mtn_cg',
    ...overrides,
  };
}

function signedHeaders(
  rawBody: Buffer,
  {
    secret = WEBHOOK_SECRET,
    timestamp = Math.floor(Date.now() / 1000).toString(),
    event = 'transaction.success',
  }: { secret?: string; timestamp?: string; event?: string } = {},
): Record<string, string> {
  const signed = Buffer.concat([Buffer.from(`${timestamp}.`), rawBody]);
  return {
    'x-webhook-signature': createHmac('sha256', secret)
      .update(signed)
      .digest('hex'),
    'x-webhook-timestamp': timestamp,
    'x-webhook-event': event,
  };
}

describe('SasPayPaymentDriver', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    // Le cache est partagé par toutes les instances : sans remise à zéro, un
    // test hériterait de la grille lue par le précédent.
    SasPayHttpClient.resetRatesCache();
  });

  afterEach(() => {
    fetchSpy?.mockRestore();
  });

  describe('initialize', () => {
    it('refuse sans numéro de téléphone', async () => {
      await expect(
        driver().initialize(initRequest({ customerPhone: undefined })),
      ).rejects.toThrow();
    });

    it('refuse sans réseau, plutôt que d’en deviner un', async () => {
      await expect(
        driver().initialize(initRequest({ channel: undefined })),
      ).rejects.toThrow();
    });

    // Un nom fabriqué sur une transaction financière se retrouve ensuite dans
    // un rapprochement bancaire : mieux vaut refuser.
    it('refuse quand le nom du lecteur est incomplet', async () => {
      await expect(
        driver().initialize(initRequest({ customerLastName: undefined })),
      ).rejects.toThrow();
    });

    it('envoie un montant décimal en chaîne, jamais un flottant', async () => {
      fetchSpy = mockFetch(
        jsonResponse({ id: 'tx-1', status: 'PENDING', checkout_url: '' }),
      );

      await driver().initialize(initRequest());

      const [url, init] = softPayCall(fetchSpy);
      expect(url).toBe('https://saspay.test/api/v1/payments/softpay/');

      const body = JSON.parse(init.body ?? '') as Record<string, unknown>;
      expect(body.amount).toBe('2500.00');
      expect(body.currency).toBe('XOF');
      expect(body.country).toBe('CG');
      expect(body.network).toBe('mtn_cg');
      expect(body.customer).toMatchObject({
        email: 'lecteur@example.test',
        first_name: 'Awa',
        last_name: 'Sossou',
        phone: '+242066600000',
      });
    });

    // Sans cet en-tête, une nouvelle tentative réseau pousse un second
    // paiement sur le téléphone du lecteur.
    it('transmet la clé d’idempotence de GeBook', async () => {
      fetchSpy = mockFetch(jsonResponse({ id: 'tx-1', status: 'PENDING' }));

      await driver().initialize(initRequest());

      const [, init] = softPayCall(fetchSpy);
      const headers = init.headers as Record<string, string>;
      expect(headers['Idempotency-Key']).toBe('gb-tx-1');
      expect(headers.Authorization).toBe('Bearer sk_test_de-test');
    });

    it('remonte une checkout_url non vide (Wave, Orange, carte)', async () => {
      fetchSpy = mockFetch(
        jsonResponse({
          id: 'tx-1',
          status: 'PENDING',
          checkout_url: 'https://pay.saspay.test/s/abc',
        }),
      );

      const result = await driver().initialize(initRequest());
      expect(result.checkoutUrl).toBe('https://pay.saspay.test/s/abc');
    });

    // Une chaîne vide affichée telle quelle donnerait un lien « Reprendre le
    // paiement » qui ne mène nulle part.
    it('ramène une checkout_url vide à null (push direct)', async () => {
      fetchSpy = mockFetch(
        jsonResponse({ id: 'tx-1', status: 'PENDING', checkout_url: '' }),
      );

      const result = await driver().initialize(initRequest());
      expect(result.checkoutUrl).toBeNull();
      expect(result.providerTransactionId).toBe('tx-1');
    });

    it('refuse une réponse sans identifiant de transaction', async () => {
      fetchSpy = mockFetch(jsonResponse({ status: 'PENDING' }));

      await expect(driver().initialize(initRequest())).rejects.toThrow();
    });

    it('traduit un 422 invalid_method en refus définitif', async () => {
      fetchSpy = mockFetch(
        jsonResponse(
          { message: "Réseau inconnu : 'mtn_xx'.", code: 'invalid_method' },
          false,
          422,
        ),
      );

      await expect(driver().initialize(initRequest())).rejects.toMatchObject({
        name: 'PaymentRejectedByProvider',
        code: 'ERR_INVALID_METHOD',
      });
    });

    // Le texte du prestataire nomme la configuration du marchand : il ne doit
    // jamais atteindre un navigateur.
    it('ne relaie jamais le message brut du prestataire', async () => {
      fetchSpy = mockFetch(
        jsonResponse(
          {
            message: 'La devise XOF ne correspond pas au pays CM.',
            code: 'currency_country_mismatch',
          },
          false,
          422,
        ),
      );

      const error = await driver()
        .initialize(initRequest())
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(PaymentRejectedByProvider);
      const message = (error as PaymentRejectedByProvider).userMessage;
      expect(message).not.toContain('XOF');
      expect(message).not.toContain('CM');
    });

    // Issue incertaine : la demande a pu aboutir, la marquer en échec serait
    // faux et la rejouer pourrait débiter deux fois.
    it('traite un 409 d’idempotence comme une issue incertaine', async () => {
      fetchSpy = mockFetch(
        jsonResponse({ code: 'idempotency_conflict' }, false, 409),
      );

      await expect(driver().initialize(initRequest())).rejects.toMatchObject({
        name: 'InvalidProviderResponse',
      });
    });

    it('n’émet jamais de seconde requête après un échec réseau', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockRejectedValue(new Error('socket hang up'));

      await expect(driver().initialize(initRequest())).rejects.toMatchObject({
        name: 'ProviderUnavailable',
      });
      // Une seule requête d'encaissement, et pas deux : c'est la règle. La
      // grille tarifaire, elle, a le droit d'échouer sans bloquer le paiement.
      expect(softPayCalls(fetchSpy)).toHaveLength(1);
    });
  });

  describe('verify', () => {
    it('lit le montant demandé, pas le montant débité', async () => {
      fetchSpy = mockFetch(jsonResponse(transaction()));

      const result = await driver().verify('tx-1');

      expect(result.outcome).toBe('successful');
      // `debited_amount` (2537.50) inclut les frais en mode ADD_ON : le
      // comparer au total de la commande ferait échouer le contrôle d'écart.
      expect(result.paidAmountMinor).toBe(250000);
      expect(result.feeMinor).toBe(3750);
    });

    it('laisse PENDING en attente, sans le confondre avec un échec', async () => {
      fetchSpy = mockFetch(jsonResponse(transaction({ status: 'PENDING' })));

      const result = await driver().verify('tx-1');
      expect(result.outcome).toBe('pending');
      expect(result.paidAmountMinor).toBe(0);
    });

    it('accepte l’enveloppe { success, data }', async () => {
      fetchSpy = mockFetch(
        jsonResponse({ success: true, data: transaction(), code: 200 }),
      );

      const result = await driver().verify('tx-1');
      expect(result.outcome).toBe('successful');
      expect(result.paidAmountMinor).toBe(250000);
    });
  });

  describe('parseWebhook', () => {
    const body = Buffer.from(
      JSON.stringify({
        event: 'transaction.success',
        data: { id: 'tx-1', status: 'SUCCESS' },
      }),
    );

    it('accepte une notification signée, après vérification serveur', async () => {
      fetchSpy = mockFetch(jsonResponse(transaction()));

      const result = await driver().parseWebhook(body, signedHeaders(body));

      expect(result.signatureValid).toBe(true);
      if (!result.signatureValid || result.outcome === null) return;
      expect(result.outcome).toBe('successful');
      expect(result.paidAmountMinor).toBe(250000);
      expect(result.transactionId).toBe('tx-1');
      // Deux livraisons du même événement portent le même identifiant : c'est
      // ce qui rend le traitement idempotent en base.
      expect(result.eventId).toBe('tx-1:SUCCESS');
      // La vérification serveur a bien eu lieu.
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('refuse une signature invalide sans interroger le prestataire', async () => {
      fetchSpy = jest.spyOn(global, 'fetch');

      const result = await driver().parseWebhook(
        body,
        signedHeaders(body, { secret: 'mauvais-secret' }),
      );

      expect(result.signatureValid).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('refuse une notification non signée', async () => {
      const result = await driver().parseWebhook(body, {});
      expect(result.signatureValid).toBe(false);
    });

    // Une notification authentique capturée puis rejouée garde une signature
    // valide : seul l'horodatage la démasque.
    it('refuse un horodatage hors de la fenêtre de 300 secondes', async () => {
      fetchSpy = jest.spyOn(global, 'fetch');
      const old = (Math.floor(Date.now() / 1000) - 400).toString();

      const result = await driver().parseWebhook(
        body,
        signedHeaders(body, { timestamp: old }),
      );

      expect(result.signatureValid).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    // Le corps est signé octet pour octet : une reconstruction JSON ne
    // redonne pas le message signé.
    it('refuse un corps altéré après signature', async () => {
      const headers = signedHeaders(body);
      const tampered = Buffer.from(
        JSON.stringify({
          event: 'transaction.success',
          data: { id: 'tx-2', status: 'SUCCESS' },
        }),
      );

      const result = await driver().parseWebhook(tampered, headers);
      expect(result.signatureValid).toBe(false);
    });

    // Le statut porté par le corps ne fait jamais foi, même signé.
    it('ne livre pas quand le corps annonce SUCCESS mais que verify dit FAILED', async () => {
      fetchSpy = mockFetch(jsonResponse(transaction({ status: 'FAILED' })));

      const result = await driver().parseWebhook(body, signedHeaders(body));

      expect(result.signatureValid).toBe(true);
      if (!result.signatureValid || result.outcome === null) return;
      expect(result.outcome).toBe('failed');
      expect(result.paidAmountMinor).toBe(0);
    });

    it('refuse quand la vérification serveur est indisponible', async () => {
      fetchSpy = mockFetch(jsonResponse({ code: 'not_found' }, false, 404));

      const result = await driver().parseWebhook(body, signedHeaders(body));
      expect(result.signatureValid).toBe(false);
    });

    // SasPay envoie tous les événements abonnés à la même URL. Un tel
    // événement est authentique : il est écarté sans être refusé, sans quoi le
    // prestataire le réessaierait cinq fois et l'afficherait en échec.
    it('écarte un événement étranger au flux d’encaissement sans le refuser', async () => {
      fetchSpy = jest.spyOn(global, 'fetch');
      const walletBody = Buffer.from(
        JSON.stringify({
          event: 'wallet_transfer.completed',
          data: { id: 'wt-1' },
        }),
      );

      const result = await driver().parseWebhook(
        walletBody,
        signedHeaders(walletBody, { event: 'wallet_transfer.completed' }),
      );

      expect(result.signatureValid).toBe(true);
      if (!result.signatureValid) return;
      expect(result.outcome).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    // `transaction.created` arrive en `PENDING` : cours normal d'un paiement.
    it('écarte un statut non définitif sans le refuser', async () => {
      fetchSpy = mockFetch(jsonResponse(transaction({ status: 'PENDING' })));

      const result = await driver().parseWebhook(body, signedHeaders(body));

      expect(result.signatureValid).toBe(true);
      if (!result.signatureValid) return;
      expect(result.outcome).toBeNull();
    });
  });

  describe('listChannels', () => {
    // Chaque canal porte son pays : c'est ce qui permet au lecteur congolais
    // et au lecteur béninois de choisir dans la même liste.
    it('remonte les réseaux ouverts de chaque pays', async () => {
      fetchSpy = mockFetch(jsonResponse([]));

      await expect(driver().listChannels()).resolves.toEqual([
        {
          code: 'mtn_cg',
          label: 'MTN Mobile Money',
          country: 'CG',
          countryName: 'Congo',
          currency: 'XAF',
          otpRequired: false,
          otpInstructions: '',
        },
        {
          code: 'mtn_bj',
          label: 'MTN Bénin',
          country: 'BJ',
          countryName: 'Bénin',
          currency: 'XOF',
          otpRequired: false,
          otpInstructions: '',
        },
        {
          code: 'wave_sn',
          label: 'Wave',
          country: 'SN',
          countryName: 'Sénégal',
          currency: 'XOF',
          otpRequired: true,
          otpInstructions: 'Composez #144# puis choisissez « Paiement ».',
        },
      ]);
    });

    // `moov_ci` n'est ouvert qu'au retrait : le proposer à l'encaissement
    // enverrait le lecteur vers un paiement qui échoue.
    it('écarte un réseau ouvert au retrait seulement', async () => {
      fetchSpy = mockFetch(jsonResponse([]));

      const codes = (await driver().listChannels()).map(
        (channel) => channel.code,
      );
      expect(codes).not.toContain('moov_ci');
    });
  });

  // Le point que SasPay impose et qu'un déploiement mono-pays casse
  // silencieusement : `country` doit suivre le réseau choisi.
  describe('pays du paiement', () => {
    it.each([
      ['mtn_cg', 'CG'],
      ['mtn_bj', 'BJ'],
      ['wave_sn', 'SN'],
    ])('envoie le pays de %s, soit %s', async (network, expected) => {
      fetchSpy = mockFetch(jsonResponse({ id: 'tx-1', status: 'PENDING' }));

      await driver().initialize(initRequest({ channel: network }));

      const [, init] = softPayCall(fetchSpy);
      const body = JSON.parse(init.body ?? '') as Record<string, unknown>;
      expect(body.network).toBe(network);
      expect(body.country).toBe(expected);
    });

    it('refuse un réseau absent de la grille du marchand', async () => {
      fetchSpy = mockFetch(jsonResponse({ id: 'tx-1', status: 'PENDING' }));

      await expect(
        driver().initialize(initRequest({ channel: 'orange_ml' })),
      ).rejects.toBeInstanceOf(PaymentRejectedByProvider);
      expect(softPayCalls(fetchSpy)).toHaveLength(0);
    });

    it('refuse un réseau ouvert au retrait seulement', async () => {
      fetchSpy = mockFetch(jsonResponse({ id: 'tx-1', status: 'PENDING' }));

      await expect(
        driver().initialize(initRequest({ channel: 'moov_ci' })),
      ).rejects.toBeInstanceOf(PaymentRejectedByProvider);
    });

    // Sans ce repli, une panne de la grille tarifaire empêcherait tout
    // encaissement — y compris sur un réseau parfaitement valide.
    it('retombe sur le pays configuré quand la grille est illisible', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockImplementation((input: RequestInfo | URL) =>
          requestUrl(input).includes('/pricing/my-rates/')
            ? Promise.reject(new Error('socket hang up'))
            : Promise.resolve(jsonResponse({ id: 'tx-1', status: 'PENDING' })),
        );

      await driver().initialize(initRequest());

      const [, init] = softPayCall(fetchSpy);
      const body = JSON.parse(init.body ?? '') as Record<string, unknown>;
      expect(body.country).toBe('CG');
    });

    it('refuse quand la grille est illisible et qu’aucun pays n’est configuré', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockRejectedValue(new Error('socket hang up'));

      await expect(
        driver({ ...ENV, SASPAY_COUNTRY: undefined }).initialize(initRequest()),
      ).rejects.toBeInstanceOf(PaymentRejectedByProvider);
    });

    it('transmet le code de confirmation quand le réseau l’exige', async () => {
      fetchSpy = mockFetch(jsonResponse({ id: 'tx-1', status: 'PENDING' }));

      await driver().initialize(
        initRequest({ channel: 'wave_sn', otp: '123456' }),
      );

      const [, init] = softPayCall(fetchSpy);
      const body = JSON.parse(init.body ?? '') as Record<string, unknown>;
      expect(body.otp).toBe('123456');
    });

    it('omet le code de confirmation quand le lecteur n’en a pas saisi', async () => {
      fetchSpy = mockFetch(jsonResponse({ id: 'tx-1', status: 'PENDING' }));

      await driver().initialize(initRequest());

      const [, init] = softPayCall(fetchSpy);
      const body = JSON.parse(init.body ?? '') as Record<string, unknown>;
      expect(body).not.toHaveProperty('otp');
    });
  });

  describe('refund', () => {
    // Aucune route de remboursement n'existe dans la spécification SasPay.
    it('refuse explicitement plutôt que de prétendre réussir', async () => {
      await expect(driver().refund()).rejects.toThrow();
    });
  });

  describe('testConnection', () => {
    it('ne fabrique jamais un succès quand la clé est absente', async () => {
      const result = await driver({
        ...ENV,
        SASPAY_API_KEY: undefined,
      }).testConnection();

      expect(result.ok).toBe(false);
      expect(result.detail).toMatch(/Échec/);
    });
  });
});

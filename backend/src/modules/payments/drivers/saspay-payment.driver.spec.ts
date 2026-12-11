import { createHmac } from 'node:crypto';
import { PaymentRejectedByProvider } from '../provider-errors';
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
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(
          jsonResponse({ id: 'tx-1', status: 'PENDING', checkout_url: '' }),
        );

      await driver().initialize(initRequest());

      const [url, init] = fetchSpy.mock.calls[0] as [
        string,
        RequestInitWithBody,
      ];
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
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse({ id: 'tx-1', status: 'PENDING' }));

      await driver().initialize(initRequest());

      const [, init] = fetchSpy.mock.calls[0] as [string, RequestInitWithBody];
      const headers = init.headers as Record<string, string>;
      expect(headers['Idempotency-Key']).toBe('gb-tx-1');
      expect(headers.Authorization).toBe('Bearer sk_test_de-test');
    });

    it('remonte une checkout_url non vide (Wave, Orange, carte)', async () => {
      fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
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
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(
          jsonResponse({ id: 'tx-1', status: 'PENDING', checkout_url: '' }),
        );

      const result = await driver().initialize(initRequest());
      expect(result.checkoutUrl).toBeNull();
      expect(result.providerTransactionId).toBe('tx-1');
    });

    it('refuse une réponse sans identifiant de transaction', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse({ status: 'PENDING' }));

      await expect(driver().initialize(initRequest())).rejects.toThrow();
    });

    it('traduit un 422 invalid_method en refus définitif', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(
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
      fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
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
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(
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
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('verify', () => {
    it('lit le montant demandé, pas le montant débité', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction()));

      const result = await driver().verify('tx-1');

      expect(result.outcome).toBe('successful');
      // `debited_amount` (2537.50) inclut les frais en mode ADD_ON : le
      // comparer au total de la commande ferait échouer le contrôle d'écart.
      expect(result.paidAmountMinor).toBe(250000);
      expect(result.feeMinor).toBe(3750);
    });

    it('laisse PENDING en attente, sans le confondre avec un échec', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction({ status: 'PENDING' })));

      const result = await driver().verify('tx-1');
      expect(result.outcome).toBe('pending');
      expect(result.paidAmountMinor).toBe(0);
    });

    it('accepte l’enveloppe { success, data }', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(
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
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction()));

      const result = await driver().parseWebhook(body, signedHeaders(body));

      expect(result.signatureValid).toBe(true);
      if (!result.signatureValid) return;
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
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction({ status: 'FAILED' })));

      const result = await driver().parseWebhook(body, signedHeaders(body));

      expect(result.signatureValid).toBe(true);
      if (!result.signatureValid) return;
      expect(result.outcome).toBe('failed');
      expect(result.paidAmountMinor).toBe(0);
    });

    it('refuse quand la vérification serveur est indisponible', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse({ code: 'not_found' }, false, 404));

      const result = await driver().parseWebhook(body, signedHeaders(body));
      expect(result.signatureValid).toBe(false);
    });

    // SasPay envoie tous les événements abonnés à la même URL.
    it('écarte un événement étranger au flux d’encaissement', async () => {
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

      expect(result.signatureValid).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('listChannels', () => {
    it('ne propose que les réseaux actifs', async () => {
      fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
        jsonResponse({
          count: 3,
          results: [
            { code: 'mtn_cg', name: 'MTN Mobile Money', is_active: true },
            { code: 'airtel_cg', name: 'Airtel Money', is_active: false },
            { code: 'wave_sn', name: 'Wave' },
          ],
        }),
      );

      await expect(driver().listChannels()).resolves.toEqual([
        { code: 'mtn_cg', label: 'MTN Mobile Money' },
        { code: 'wave_sn', label: 'Wave' },
      ]);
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

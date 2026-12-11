import { createHmac } from 'node:crypto';
import { SasPayPayoutDriver } from './saspay-payout.driver';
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
): SasPayPayoutDriver {
  return new SasPayPayoutDriver(fakeProviderConfig(env));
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

function payoutRequest(overrides: Record<string, unknown> = {}) {
  return {
    idempotencyKey: 'gb-po-1',
    payoutReference: 'po-0001',
    amountMinor: 1000000,
    currency: 'XAF',
    beneficiaryName: 'Awa Sossou',
    beneficiaryCountry: 'CG',
    beneficiaryAccount: '+242066600000',
    method: 'mtn_cg',
    ...overrides,
  } as Parameters<SasPayPayoutDriver['initiate']>[0];
}

function transaction(overrides: Record<string, unknown> = {}) {
  return {
    id: 'po-tx-1',
    reference: 'TXN-20261210-000731',
    status: 'PENDING',
    requested_amount: '10000.00',
    net_amount: '9850.00',
    client_fee: '150.00',
    currency: 'XAF',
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

describe('SasPayPayoutDriver', () => {
  let fetchSpy: jest.SpyInstance;

  afterEach(() => {
    fetchSpy?.mockRestore();
  });

  describe('initiate', () => {
    it('envoie le bénéficiaire, le pays et le montant décimal', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse({ id: 'po-tx-1' }));

      const result = await driver().initiate(payoutRequest());

      const [url, init] = fetchSpy.mock.calls[0] as [
        string,
        RequestInitWithBody,
      ];
      expect(url).toBe('https://saspay.test/api/v1/payouts/initialize/');

      const body = JSON.parse(init.body ?? '') as Record<string, unknown>;
      expect(body.amount).toBe('10000.00');
      expect(body.currency).toBe('XAF');
      // Le pays du bénéficiaire, jamais celui du compte marchand : SasPay ne
      // convertit pas côté payout.
      expect(body.country).toBe('CG');
      expect(body.method).toBe('mtn_cg');
      expect(body.recipient).toEqual({ msisdn: '242066600000' });
      expect(result.providerTransactionId).toBe('po-tx-1');
    });

    // Sans cet en-tête, une nouvelle tentative envoie un SECOND virement au
    // bénéficiaire : c'est la garantie la plus coûteuse à perdre.
    it('transmet la clé d’idempotence de GeBook', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse({ id: 'po-tx-1' }));

      await driver().initiate(payoutRequest());

      const [, init] = fetchSpy.mock.calls[0] as [string, RequestInitWithBody];
      expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(
        'gb-po-1',
      );
    });

    it('n’émet jamais de seconde requête après un échec réseau', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockRejectedValue(new Error('socket hang up'));

      await expect(driver().initiate(payoutRequest())).rejects.toMatchObject({
        name: 'ProviderUnavailable',
      });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('refuse un pays absent ou mal formé avant tout appel', async () => {
      fetchSpy = jest.spyOn(global, 'fetch');

      await expect(
        driver().initiate(payoutRequest({ beneficiaryCountry: 'CGO' })),
      ).rejects.toThrow();
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('refuse un numéro de bénéficiaire invalide avant tout appel', async () => {
      fetchSpy = jest.spyOn(global, 'fetch');

      await expect(
        driver().initiate(payoutRequest({ beneficiaryAccount: '06-12' })),
      ).rejects.toThrow();
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('refuse sans méthode, plutôt que d’en deviner une', async () => {
      await expect(
        driver().initiate(payoutRequest({ method: '', channel: undefined })),
      ).rejects.toThrow();
    });

    // L'IP non whitelistée est l'échec le plus fréquent du premier payout, et
    // il ne se corrige que dans le tableau de bord SasPay.
    it('traduit un 403 ip_not_whitelisted en refus définitif', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(
          jsonResponse(
            { message: 'IP non autorisée', code: 'ip_not_whitelisted' },
            false,
            403,
          ),
        );

      await expect(driver().initiate(payoutRequest())).rejects.toMatchObject({
        name: 'PaymentRejectedByProvider',
        code: 'ERR_IP_NOT_WHITELISTED',
      });
    });

    it('traduit un 422 currency_country_mismatch en refus définitif', async () => {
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

      await expect(driver().initiate(payoutRequest())).rejects.toMatchObject({
        code: 'ERR_CURRENCY_COUNTRY_MISMATCH',
      });
    });

    it('refuse une réponse sans identifiant de transaction', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse({ message: 'ok' }));

      await expect(driver().initiate(payoutRequest())).rejects.toThrow();
    });

    it('découpe le nom du bénéficiaire sans en fabriquer la moitié', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse({ id: 'po-tx-1' }));

      await driver().initiate(payoutRequest({ beneficiaryName: 'Awa' }));

      const [, init] = fetchSpy.mock.calls[0] as [string, RequestInitWithBody];
      const body = JSON.parse(init.body ?? '') as {
        customer: Record<string, string>;
      };
      expect(body.customer.first_name).toBe('Awa');
      expect(body.customer.last_name).toBeUndefined();
    });
  });

  describe('verify', () => {
    // Un reversement reste asynchrone bien après l'initiation.
    it('laisse PENDING en attente, jamais en échec', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction()));

      const result = await driver().verify('po-tx-1');
      expect(result.outcome).toBe('pending');
      expect(result.paidAmountMinor).toBe(0);
    });

    it('lit le montant demandé sur un reversement réussi', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction({ status: 'SUCCESS' })));

      const result = await driver().verify('po-tx-1');
      expect(result.outcome).toBe('successful');
      expect(result.paidAmountMinor).toBe(1000000);
    });

    it('interroge la route payout, pas celle du pay-in', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction()));

      await driver().verify('po-tx-1');

      const [url] = fetchSpy.mock.calls[0] as [string, RequestInitWithBody];
      expect(url).toBe('https://saspay.test/api/v1/payouts/po-tx-1/verify/');
    });
  });

  describe('parseWebhook', () => {
    const body = Buffer.from(
      JSON.stringify({
        event: 'transaction.success',
        data: { id: 'po-tx-1', status: 'SUCCESS' },
      }),
    );

    it('accepte une notification signée, après vérification serveur', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction({ status: 'SUCCESS' })));

      const result = await driver().parseWebhook(body, signedHeaders(body));

      expect(result.signatureValid).toBe(true);
      if (!result.signatureValid) return;
      expect(result.outcome).toBe('successful');
      expect(result.eventId).toBe('po-tx-1:SUCCESS');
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

    it('refuse un horodatage hors de la fenêtre de 300 secondes', async () => {
      const old = (Math.floor(Date.now() / 1000) - 400).toString();

      const result = await driver().parseWebhook(
        body,
        signedHeaders(body, { timestamp: old }),
      );
      expect(result.signatureValid).toBe(false);
    });

    // Le statut porté par le corps ne fait jamais foi, même signé.
    it('ne confirme pas un reversement que verify dit encore PENDING', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse(transaction({ status: 'PENDING' })));

      const result = await driver().parseWebhook(body, signedHeaders(body));

      expect(result.signatureValid).toBe(true);
      if (!result.signatureValid) return;
      expect(result.outcome).toBe('pending');
      expect(result.paidAmountMinor).toBe(0);
    });
  });

  describe('testConnection', () => {
    it('nomme un identifiant manquant au lieu d’une panne réseau', async () => {
      const result = await driver({
        ...ENV,
        SASPAY_API_KEY: undefined,
      }).testConnection();

      expect(result.ok).toBe(false);
      expect(result.detail).toMatch(/identifiant obligatoire/);
    });

    it('rappelle la whitelist IP quand la connexion réussit', async () => {
      fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(jsonResponse({ count: 0, results: [] }));

      const result = await driver().testConnection();
      expect(result.ok).toBe(true);
      expect(result.detail).toMatch(/whitelist/);
    });
  });
});

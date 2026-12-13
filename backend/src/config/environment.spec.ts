import { NodeEnvironment, validateEnvironment } from './environment';

const baseEnvironment = {
  NODE_ENV: 'development',
  PORT: '3001',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/gebook_db',
  CORS_ORIGINS: 'http://localhost:3000',
  APP_DEBUG: 'true',
};

const PRODUCTION_WEBHOOK_SECRET =
  'un-secret-de-production-suffisamment-long-pour-etre-accepte';

const PRODUCTION_SETUP_TOKEN =
  'un-jeton-de-configuration-suffisamment-long-pour-etre-accepte';

const PRODUCTION_ENCRYPTION_KEY = 'b'.repeat(64);
/** Distincte de `PRODUCTION_ENCRYPTION_KEY` : les deux clés ne doivent jamais
 * être confondues, et un test qui les partagerait ne verrait pas une inversion
 * des deux variables. */
const PRODUCTION_TOTP_ENCRYPTION_KEY = 'c'.repeat(64);

const PRODUCTION_TURNSTILE_SECRET_KEY =
  'un-secret-turnstile-de-production-suffisamment-long';

describe('validateEnvironment', () => {
  it('accepte une configuration complète et convertit les types', () => {
    const environment = validateEnvironment(baseEnvironment);

    expect(environment.NODE_ENV).toBe(NodeEnvironment.development);
    expect(environment.PORT).toBe(3001);
    expect(environment.APP_DEBUG).toBe(true);
    expect(environment.CORS_ORIGINS).toEqual(['http://localhost:3000']);
  });

  it('découpe la liste des origines autorisées', () => {
    const environment = validateEnvironment({
      ...baseEnvironment,
      CORS_ORIGINS: 'http://localhost:3000, https://gebook.cg',
    });

    expect(environment.CORS_ORIGINS).toEqual([
      'http://localhost:3000',
      'https://gebook.cg',
    ]);
  });

  it('refuse le démarrage si DATABASE_URL est absente', () => {
    const incomplete: Record<string, string> = { ...baseEnvironment };
    delete incomplete.DATABASE_URL;

    expect(() => validateEnvironment(incomplete)).toThrow(
      /DATABASE_URL est obligatoire/,
    );
  });

  it('refuse le démarrage si aucune origine n’est autorisée', () => {
    expect(() =>
      validateEnvironment({ ...baseEnvironment, CORS_ORIGINS: '' }),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('refuse un port hors bornes', () => {
    expect(() =>
      validateEnvironment({ ...baseEnvironment, PORT: '70000' }),
    ).toThrow(/PORT/);
  });

  it('refuse le mode débogage en production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        NODE_ENV: 'production',
        APP_DEBUG: 'true',
      }),
    ).toThrow(/APP_DEBUG/);
  });

  it('accepte la production lorsque le débogage est désactivé', () => {
    const environment = validateEnvironment({
      ...baseEnvironment,
      NODE_ENV: 'production',
      APP_DEBUG: 'false',
      PAYMENT_WEBHOOK_SECRET: PRODUCTION_WEBHOOK_SECRET,
      SETUP_TOKEN: PRODUCTION_SETUP_TOKEN,
      CREDENTIALS_ENCRYPTION_KEY: PRODUCTION_ENCRYPTION_KEY,
      TOTP_ENCRYPTION_KEY: PRODUCTION_TOTP_ENCRYPTION_KEY,
      TURNSTILE_SECRET_KEY: PRODUCTION_TURNSTILE_SECRET_KEY,
    });

    expect(environment.NODE_ENV).toBe(NodeEnvironment.production);
    expect(environment.APP_DEBUG).toBe(false);
  });

  it('fournit un secret de webhook par défaut hors production', () => {
    expect(
      validateEnvironment(baseEnvironment).PAYMENT_WEBHOOK_SECRET.length,
    ).toBeGreaterThanOrEqual(32);
  });

  it('refuse un secret de webhook trop court', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        PAYMENT_WEBHOOK_SECRET: 'trop-court',
      }),
    ).toThrow(/PAYMENT_WEBHOOK_SECRET/);
  });

  it('refuse la production tant que le secret de développement n’a pas été remplacé', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        NODE_ENV: 'production',
        APP_DEBUG: 'false',
      }),
    ).toThrow(/PAYMENT_WEBHOOK_SECRET/);
  });

  it('fournit un jeton de configuration par défaut hors production', () => {
    expect(
      validateEnvironment(baseEnvironment).SETUP_TOKEN.length,
    ).toBeGreaterThanOrEqual(32);
  });

  it('refuse un jeton de configuration trop court', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        SETUP_TOKEN: 'trop-court',
      }),
    ).toThrow(/SETUP_TOKEN/);
  });

  it('refuse la production tant que le jeton de configuration par défaut n’a pas été remplacé', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        NODE_ENV: 'production',
        APP_DEBUG: 'false',
        PAYMENT_WEBHOOK_SECRET: PRODUCTION_WEBHOOK_SECRET,
      }),
    ).toThrow(/SETUP_TOKEN/);
  });

  it('fournit une clé de chiffrement des identifiants par défaut hors production', () => {
    expect(
      validateEnvironment(baseEnvironment).CREDENTIALS_ENCRYPTION_KEY.length,
    ).toBe(64);
  });

  it('refuse une clé de chiffrement qui ne représente pas 32 octets', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        CREDENTIALS_ENCRYPTION_KEY: 'trop-court',
      }),
    ).toThrow(/CREDENTIALS_ENCRYPTION_KEY/);
  });

  it('refuse la production tant que la clé de chiffrement par défaut n’a pas été remplacée', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        NODE_ENV: 'production',
        APP_DEBUG: 'false',
        PAYMENT_WEBHOOK_SECRET: PRODUCTION_WEBHOOK_SECRET,
        SETUP_TOKEN: PRODUCTION_SETUP_TOKEN,
      }),
    ).toThrow(/CREDENTIALS_ENCRYPTION_KEY/);
  });

  it('fournit une clé secrète Turnstile de test par défaut hors production', () => {
    expect(validateEnvironment(baseEnvironment).TURNSTILE_SECRET_KEY).toBe(
      '1x0000000000000000000000000000000AA',
    );
  });

  it('refuse la production tant que la clé Turnstile de test n’a pas été remplacée', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        NODE_ENV: 'production',
        APP_DEBUG: 'false',
        PAYMENT_WEBHOOK_SECRET: PRODUCTION_WEBHOOK_SECRET,
        SETUP_TOKEN: PRODUCTION_SETUP_TOKEN,
        CREDENTIALS_ENCRYPTION_KEY: PRODUCTION_ENCRYPTION_KEY,
        TOTP_ENCRYPTION_KEY: PRODUCTION_TOTP_ENCRYPTION_KEY,
      }),
    ).toThrow(/TURNSTILE_SECRET_KEY/);
  });
});

describe('validateEnvironment — SasPay', () => {
  it('accepte une configuration SasPay valide', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        SASPAY_API_URL: 'https://api.saspay.me/api/v1',
        SASPAY_API_KEY: 'sk_test_abcdef123456',
        SASPAY_COUNTRY: 'CG',
        SASPAY_NETWORK: 'mtn_cg',
        SASPAY_FEE_CHARGE_MODE: 'ADD_ON',
      }),
    ).not.toThrow();
  });

  it('traite les valeurs vides du .env.example comme absentes', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        SASPAY_API_URL: '',
        SASPAY_API_KEY: '',
        SASPAY_COUNTRY: '',
        SASPAY_NETWORK: '',
        SASPAY_FEE_CHARGE_MODE: '',
      }),
    ).not.toThrow();
  });

  it.each([
    [{ SASPAY_API_URL: 'pas une url' }, /SASPAY_API_URL/],
    [{ SASPAY_API_KEY: 'pk_test_123' }, /SASPAY_API_KEY/],
    [{ SASPAY_COUNTRY: 'CGO' }, /SASPAY_COUNTRY/],
    [{ SASPAY_NETWORK: 'MTN CG' }, /SASPAY_NETWORK/],
    [{ SASPAY_FEE_CHARGE_MODE: 'GRATUIT' }, /SASPAY_FEE_CHARGE_MODE/],
  ])('refuse %j au démarrage', (extra, message) => {
    expect(() => validateEnvironment({ ...baseEnvironment, ...extra })).toThrow(
      message,
    );
  });

  // Le garde-fou qui compte le plus : une clé de production branchée sur une
  // installation de développement encaisserait de vrais paiements.
  it('refuse une clé « sk_live_ » hors production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        SASPAY_API_KEY: 'sk_live_abcdef123456',
      }),
    ).toThrow(/hors production/);
  });

  it('accepte une clé « sk_live_ » en production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        NODE_ENV: 'production',
        APP_DEBUG: 'false',
        PAYMENT_WEBHOOK_SECRET: PRODUCTION_WEBHOOK_SECRET,
        SETUP_TOKEN: PRODUCTION_SETUP_TOKEN,
        CREDENTIALS_ENCRYPTION_KEY: PRODUCTION_ENCRYPTION_KEY,
        TOTP_ENCRYPTION_KEY: PRODUCTION_TOTP_ENCRYPTION_KEY,
        TURNSTILE_SECRET_KEY: PRODUCTION_TURNSTILE_SECRET_KEY,
        SASPAY_API_KEY: 'sk_live_abcdef123456',
      }),
    ).not.toThrow();
  });

  it('refuse une URL SasPay en clair (http) en production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        NODE_ENV: 'production',
        APP_DEBUG: 'false',
        PAYMENT_WEBHOOK_SECRET: PRODUCTION_WEBHOOK_SECRET,
        SETUP_TOKEN: PRODUCTION_SETUP_TOKEN,
        CREDENTIALS_ENCRYPTION_KEY: PRODUCTION_ENCRYPTION_KEY,
        TOTP_ENCRYPTION_KEY: PRODUCTION_TOTP_ENCRYPTION_KEY,
        TURNSTILE_SECRET_KEY: PRODUCTION_TURNSTILE_SECRET_KEY,
        SASPAY_API_URL: 'http://api.saspay.me/api/v1',
      }),
    ).toThrow(/HTTPS/);
  });
});

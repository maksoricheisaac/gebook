import type { ConfigService } from '@nestjs/config';
import * as OTPAuth from 'otpauth';
import { TotpService } from './totp.service';

const EMAIL = 'jeanne@exemple.test';

const config = {
  get: () => 'test',
} as unknown as ConfigService;

/** Code attendu par une implémentation tierce, à un instant donné. */
function codeAt(secret: string, timestampMs: number): string {
  return new OTPAuth.TOTP({
    issuer: 'GeBook (test)',
    label: EMAIL,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  }).generate({ timestamp: timestampMs });
}

describe('TotpService', () => {
  const service = new TotpService(config);

  afterEach(() => {
    jest.useRealTimers();
  });

  it('génère un secret base32 de 160 bits et une URI otpauth complète', () => {
    const { secret, uri } = service.generate(EMAIL);

    // 20 octets en base32 = 32 caractères.
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);

    const url = new URL(uri);
    expect(url.protocol).toBe('otpauth:');
    expect(url.host).toBe('totp');
    expect(url.searchParams.get('algorithm')).toBe('SHA1');
    expect(url.searchParams.get('digits')).toBe('6');
    expect(url.searchParams.get('period')).toBe('30');
    expect(url.searchParams.get('secret')).toBe(secret);
    // L'émetteur distingue les environnements : sans cela, la même entrée
    // s'afficherait pour la recette et pour la production.
    expect(url.searchParams.get('issuer')).toBe('GeBook (test)');
  });

  it('produit un secret différent à chaque appel', () => {
    const secrets = new Set(
      Array.from({ length: 20 }, () => service.generate(EMAIL).secret),
    );

    expect(secrets.size).toBe(20);
  });

  it('accepte le code de l’intervalle courant et renvoie son compteur', () => {
    const { secret } = service.generate(EMAIL);
    const now = Date.UTC(2026, 11, 13, 10, 0, 0);
    jest.useFakeTimers().setSystemTime(now);

    const counter = service.verify(secret, EMAIL, codeAt(secret, now));

    expect(counter).toBe(Math.floor(now / 1000 / 30));
  });

  it('refuse un code incorrect', () => {
    const { secret } = service.generate(EMAIL);
    const now = Date.UTC(2026, 11, 13, 10, 0, 0);
    jest.useFakeTimers().setSystemTime(now);

    const valid = codeAt(secret, now);
    // Un code voisin, de même forme : ce n'est pas la forme qui est refusée.
    const wrong = String((Number(valid) + 1) % 1_000_000).padStart(6, '0');

    expect(service.verify(secret, EMAIL, wrong)).toBeNull();
  });

  it('tolère un intervalle de dérive d’horloge, de part et d’autre', () => {
    const { secret } = service.generate(EMAIL);
    const now = Date.UTC(2026, 11, 13, 10, 0, 0);
    jest.useFakeTimers().setSystemTime(now);

    const previous = service.verify(
      secret,
      EMAIL,
      codeAt(secret, now - 30_000),
    );
    const next = service.verify(secret, EMAIL, codeAt(secret, now + 30_000));

    expect(previous).toBe(service.counterAt(now) - 1);
    expect(next).toBe(service.counterAt(now) + 1);
  });

  it('refuse un code expiré au-delà de la fenêtre de tolérance', () => {
    const { secret } = service.generate(EMAIL);
    const now = Date.UTC(2026, 11, 13, 10, 0, 0);
    jest.useFakeTimers().setSystemTime(now);

    // Deux intervalles en arrière : hors de la fenêtre de ±1.
    expect(
      service.verify(secret, EMAIL, codeAt(secret, now - 60_000)),
    ).toBeNull();
    // Et cinq minutes en arrière, très largement expiré.
    expect(
      service.verify(secret, EMAIL, codeAt(secret, now - 300_000)),
    ).toBeNull();
  });

  it('refuse le code d’un autre secret', () => {
    const mine = service.generate(EMAIL);
    const other = service.generate(EMAIL);
    const now = Date.UTC(2026, 11, 13, 10, 0, 0);
    jest.useFakeTimers().setSystemTime(now);

    expect(
      service.verify(mine.secret, EMAIL, codeAt(other.secret, now)),
    ).toBeNull();
  });

  it('normalise les espaces recopiés depuis l’application', () => {
    const { secret } = service.generate(EMAIL);
    const now = Date.UTC(2026, 11, 13, 10, 0, 0);
    jest.useFakeTimers().setSystemTime(now);

    const code = codeAt(secret, now);
    const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;

    expect(service.verify(secret, EMAIL, spaced)).toBe(service.counterAt(now));
  });

  it.each([['12345'], ['1234567'], ['abcdef'], [''], ['  '], ['12 34 5a']])(
    'refuse une saisie qui n’est pas six chiffres : %p',
    (input) => {
      const { secret } = service.generate(EMAIL);

      expect(service.verify(secret, EMAIL, input)).toBeNull();
    },
  );

  it('produit un QR Code PNG en data URI', async () => {
    const { uri } = service.generate(EMAIL);

    const dataUrl = await service.qrCodeDataUrl(uri);

    expect(dataUrl).toMatch(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/);
  });

  it('fait avancer le compteur d’une unité toutes les 30 secondes', () => {
    const now = Date.UTC(2026, 11, 13, 10, 0, 0);

    expect(service.counterAt(now + 29_999)).toBe(service.counterAt(now));
    expect(service.counterAt(now + 30_000)).toBe(service.counterAt(now) + 1);
  });
});

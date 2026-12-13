import {
  BadRequestException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import * as OTPAuth from 'otpauth';
import { EncryptionService } from '@common/crypto/encryption.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type { LoginThrottleService } from './login-throttle.service';
import type { PendingLoginService } from './pending-login.service';
import type { RecoveryCodeService } from './recovery-code.service';
import type { SessionService } from './session.service';
import { TotpService } from './totp.service';
import { TwoFactorService } from './two-factor.service';

const EMAIL = 'jeanne@exemple.test';
const USER_ID = 'user-1';

/**
 * Vrai `EncryptionService` et vrai `TotpService` : ce sont eux qui garantissent
 * que le secret stocké est bien déchiffrable et que le code vérifié est bien
 * celui de la norme. Les simuler reviendrait à tester la simulation.
 */
const config = {
  get: () => 'test',
  getOrThrow: (key: string) => {
    if (key === 'TOTP_ENCRYPTION_KEY') {
      return 'c'.repeat(64);
    }
    throw new Error(`Clé inattendue : ${key}`);
  },
} as unknown as ConfigService;

const encryption = new EncryptionService(config);
const totp = new TotpService(config);

interface Harness {
  service: TwoFactorService;
  rows: { userTwoFactor: TwoFactorRow | null };
  throttleHits: string[];
  sessionsDestroyed: { userId: string; except?: string }[];
  recovery: { replaced: number; consumed: string[]; nextConsume: boolean };
}

interface TwoFactorRow {
  userId: string;
  secretEncrypted: string;
  enabled: boolean;
  confirmedAt: Date | null;
  lastAcceptedCounter: bigint | null;
}

function harness(
  initial: TwoFactorRow | null = null,
  /** Compteur de tentatives déjà saturé, pour les tests de limitation. */
  throttled = false,
): Harness {
  const rows: { userTwoFactor: TwoFactorRow | null } = {
    userTwoFactor: initial,
  };
  const throttleHits: string[] = [];
  const sessionsDestroyed: { userId: string; except?: string }[] = [];
  const recovery = {
    replaced: 0,
    consumed: [] as string[],
    nextConsume: false,
  };

  const prisma = {
    userTwoFactor: {
      findUnique: () => Promise.resolve(rows.userTwoFactor),
      upsert: ({
        create,
        update,
      }: {
        create: TwoFactorRow;
        update: Partial<TwoFactorRow>;
      }) => {
        rows.userTwoFactor = rows.userTwoFactor
          ? { ...rows.userTwoFactor, ...update }
          : {
              ...create,
              enabled: false,
              confirmedAt: null,
              lastAcceptedCounter: null,
            };
        return Promise.resolve(rows.userTwoFactor);
      },
      update: ({ data }: { data: Partial<TwoFactorRow> }) => {
        rows.userTwoFactor = {
          ...(rows.userTwoFactor as TwoFactorRow),
          ...data,
        };
        return Promise.resolve(rows.userTwoFactor);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { lastAcceptedCounter: bigint | null };
        data: { lastAcceptedCounter: bigint };
      }) => {
        const row = rows.userTwoFactor as TwoFactorRow;
        // Reproduit la condition SQL : l'écriture n'a lieu que si le compteur
        // attendu est toujours celui qu'on avait lu.
        if (row.lastAcceptedCounter !== where.lastAcceptedCounter) {
          return Promise.resolve({ count: 0 });
        }
        row.lastAcceptedCounter = data.lastAcceptedCounter;
        return Promise.resolve({ count: 1 });
      },
      deleteMany: () => {
        rows.userTwoFactor = null;
        return Promise.resolve({ count: 1 });
      },
    },
    twoFactorRecoveryCode: { deleteMany: () => Promise.resolve({ count: 0 }) },
    loginOtp: { deleteMany: () => Promise.resolve({ count: 0 }) },
    pendingLogin: { deleteMany: () => Promise.resolve({ count: 0 }) },
    user: {
      findUniqueOrThrow: () =>
        // Hachage argon2 volontairement invalide : `argon2.verify` échoue, ce
        // qui est le comportement attendu pour « mauvais mot de passe ».
        Promise.resolve({ passwordHash: '$argon2id$invalide' }),
    },
    $transaction: (operations: Promise<unknown>[]) => Promise.all(operations),
  } as unknown as PrismaService;

  const recoveryCodes = {
    replaceAll: () => {
      recovery.replaced += 1;
      return Promise.resolve(
        Array.from({ length: 10 }, (_, index) => `CODE${index}-AAAAA`),
      );
    },
    consume: (_userId: string, code: string) => {
      recovery.consumed.push(code);
      return Promise.resolve(recovery.nextConsume);
    },
    status: () => Promise.resolve({ total: 10, remaining: 10 }),
    destroyAllForUser: () => Promise.resolve(),
  } as unknown as RecoveryCodeService;

  const pendingLogins = {
    destroyAllForUser: () => Promise.resolve(),
  } as unknown as PendingLoginService;

  const sessions = {
    destroyAllForUser: (userId: string, except?: string) => {
      sessionsDestroyed.push({ userId, except });
      return Promise.resolve();
    },
  } as unknown as SessionService;

  const throttle = {
    isBlocked: () => Promise.resolve(throttled),
    hit: (scope: string) => {
      throttleHits.push(scope);
      return Promise.resolve();
    },
    clear: () => Promise.resolve(),
  } as unknown as LoginThrottleService;

  const service = new TwoFactorService(
    prisma,
    totp,
    recoveryCodes,
    pendingLogins,
    sessions,
    throttle,
    encryption,
  );

  return { service, rows, throttleHits, sessionsDestroyed, recovery };
}

/** Ligne d'un compte dont l'enrôlement est confirmé, pour un secret donné. */
function enabledRow(secret: string): TwoFactorRow {
  return {
    userId: USER_ID,
    secretEncrypted: encryption.encryptWith('TOTP_ENCRYPTION_KEY', secret),
    enabled: true,
    confirmedAt: new Date('2026-12-01T00:00:00.000Z'),
    lastAcceptedCounter: null,
  };
}

const NOW = Date.UTC(2026, 11, 13, 10, 0, 0);

/**
 * Code attendu pour un intervalle donné, calculé par la bibliothèque plutôt
 * que par le service : un test qui réutiliserait `TotpService` pour produire
 * le code qu'il donne ensuite à `TotpService` ne vérifierait rien d'autre que
 * sa cohérence avec lui-même.
 */
function codeForCounter(secret: string, counter: number): string {
  return OTPAuth.TOTP.generate({
    secret: OTPAuth.Secret.fromBase32(secret),
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    timestamp: counter * 30 * 1000,
  });
}

/** Code attendu à `NOW`. */
function currentCode(secret: string): string {
  return codeForCounter(secret, totp.counterAt(NOW));
}

describe('TwoFactorService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  describe('obligation selon le rôle (brief §2.4)', () => {
    it('impose le second facteur à un administrateur', () => {
      expect(TwoFactorService.isRequiredFor(['admin'])).toBe(true);
    });

    it.each([[['author']], [['reader']], [['author', 'reader']], [[]]])(
      'le laisse facultatif pour %p',
      (roles) => {
        expect(TwoFactorService.isRequiredFor(roles)).toBe(false);
      },
    );
  });

  describe('enrôlement', () => {
    it('stocke le secret chiffré et n’active rien avant vérification', async () => {
      const { service, rows } = harness();

      const enrollment = await service.startEnrollment(USER_ID, EMAIL);

      expect(enrollment.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
      expect(enrollment.manualEntryKey).toMatch(/^[A-Z2-7]{32}$/);

      const row = rows.userTwoFactor as TwoFactorRow;
      // Le secret n'est jamais en clair en base…
      expect(row.secretEncrypted).not.toContain(enrollment.manualEntryKey);
      // …mais reste déchiffrable avec la bonne clé.
      expect(
        encryption.decryptWith('TOTP_ENCRYPTION_KEY', row.secretEncrypted),
      ).toBe(enrollment.manualEntryKey);
      // Et surtout : la protection n'est pas active.
      expect(row.enabled).toBe(false);
      expect(row.confirmedAt).toBeNull();
      expect(await service.isEnabled(USER_ID)).toBe(false);
    });

    it('refuse de redémarrer un enrôlement déjà confirmé', async () => {
      const { service } = harness(enabledRow('A'.repeat(32)));

      await expect(service.startEnrollment(USER_ID, EMAIL)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('active la protection et remet dix codes après un premier code valide', async () => {
      const { service, rows, recovery } = harness();
      const { manualEntryKey } = await service.startEnrollment(USER_ID, EMAIL);
      jest.useFakeTimers().setSystemTime(NOW);

      const codes = await service.confirmEnrollment(
        USER_ID,
        EMAIL,
        currentCode(manualEntryKey),
      );

      expect(codes).toHaveLength(10);
      expect(recovery.replaced).toBe(1);
      const row = rows.userTwoFactor as TwoFactorRow;
      expect(row.enabled).toBe(true);
      expect(row.confirmedAt).toBeInstanceOf(Date);
      expect(row.lastAcceptedCounter).toBe(BigInt(totp.counterAt(NOW)));
    });

    it('laisse la protection inactive si le premier code est faux', async () => {
      const { service, rows, throttleHits, recovery } = harness();
      await service.startEnrollment(USER_ID, EMAIL);
      jest.useFakeTimers().setSystemTime(NOW);

      await expect(
        service.confirmEnrollment(USER_ID, EMAIL, '000000'),
      ).rejects.toThrow(UnauthorizedException);

      expect((rows.userTwoFactor as TwoFactorRow).enabled).toBe(false);
      expect(throttleHits).toContain('totp_verify');
      // Aucun code de récupération n'a été remis pour une activation qui
      // n'a pas eu lieu.
      expect(recovery.replaced).toBe(0);
    });

    it('refuse de confirmer sans enrôlement en attente', async () => {
      const { service } = harness();

      await expect(
        service.confirmEnrollment(USER_ID, EMAIL, '000000'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('vérification d’un code', () => {
    it('accepte un code valide et enregistre l’intervalle', async () => {
      const secret = 'A'.repeat(32);
      const { service, rows } = harness(enabledRow(secret));
      jest.useFakeTimers().setSystemTime(NOW);

      expect(
        await service.verifyCode(USER_ID, EMAIL, currentCode(secret)),
      ).toBe(true);
      expect((rows.userTwoFactor as TwoFactorRow).lastAcceptedCounter).toBe(
        BigInt(totp.counterAt(NOW)),
      );
    });

    it('refuse le rejeu d’un code déjà accepté, même encore valide', async () => {
      const secret = 'A'.repeat(32);
      const { service } = harness(enabledRow(secret));
      jest.useFakeTimers().setSystemTime(NOW);
      const code = currentCode(secret);

      expect(await service.verifyCode(USER_ID, EMAIL, code)).toBe(true);
      // Même instant, même code : mathématiquement toujours valide, mais déjà
      // consommé. C'est l'exigence anti-rejeu du brief.
      expect(await service.verifyCode(USER_ID, EMAIL, code)).toBe(false);
    });

    it('refuse un code d’un intervalle antérieur à celui déjà accepté', async () => {
      const secret = 'A'.repeat(32);
      const row = enabledRow(secret);
      row.lastAcceptedCounter = BigInt(totp.counterAt(NOW));
      const { service } = harness(row);
      jest.useFakeTimers().setSystemTime(NOW);

      // Le code de l'intervalle précédent est dans la fenêtre de tolérance,
      // mais son compteur est inférieur à celui déjà accepté.
      const previous = codeForCounter(secret, totp.counterAt(NOW) - 1);

      expect(await service.verifyCode(USER_ID, EMAIL, previous)).toBe(false);
    });

    it('refuse tout code si la protection n’est pas active', async () => {
      const secret = 'A'.repeat(32);
      const row = enabledRow(secret);
      row.enabled = false;
      const { service } = harness(row);
      jest.useFakeTimers().setSystemTime(NOW);

      expect(
        await service.verifyCode(USER_ID, EMAIL, currentCode(secret)),
      ).toBe(false);
    });
  });

  describe('désactivation', () => {
    it('est refusée à un administrateur, dont le rôle l’impose', async () => {
      const secret = 'A'.repeat(32);
      const { service, sessionsDestroyed } = harness(enabledRow(secret));
      jest.useFakeTimers().setSystemTime(NOW);

      await expect(
        service.disable(
          USER_ID,
          EMAIL,
          ['admin'],
          'MotDePasse1',
          currentCode(secret),
          'session-token',
        ),
      ).rejects.toThrow(BadRequestException);

      // Rien n'a bougé : ni la protection, ni les sessions.
      expect(await service.isEnabled(USER_ID)).toBe(true);
      expect(sessionsDestroyed).toHaveLength(0);
    });

    it('exige le mot de passe, pas seulement un code valide', async () => {
      const secret = 'A'.repeat(32);
      const { service } = harness(enabledRow(secret));
      jest.useFakeTimers().setSystemTime(NOW);

      // Le faux Prisma renvoie un hachage invalide : argon2 échoue.
      await expect(
        service.disable(
          USER_ID,
          EMAIL,
          ['reader'],
          'MauvaisMotDePasse',
          currentCode(secret),
          'session-token',
        ),
      ).rejects.toThrow(UnauthorizedException);

      expect(await service.isEnabled(USER_ID)).toBe(true);
    });
  });

  describe('état du compte', () => {
    it('ne divulgue ni secret ni code', async () => {
      const { service } = harness(enabledRow('A'.repeat(32)));

      const status = await service.status(USER_ID, ['reader']);

      expect(Object.keys(status).sort()).toEqual([
        'confirmedAt',
        'enabled',
        'mandatory',
        'recoveryCodes',
        'required',
      ]);
      expect(JSON.stringify(status)).not.toContain('AAAA');
    });

    it('signale l’obligation d’un administrateur non protégé', async () => {
      const { service } = harness();

      const status = await service.status(USER_ID, ['admin']);

      expect(status.enabled).toBe(false);
      expect(status.required).toBe(true);
    });

    it('lève l’obligation une fois la protection active', async () => {
      const { service } = harness(enabledRow('A'.repeat(32)));

      const status = await service.status(USER_ID, ['admin']);

      expect(status.enabled).toBe(true);
      expect(status.required).toBe(false);
      // L'obligation de rôle, elle, ne disparaît pas : c'est ce que l'interface
      // lit pour ne pas offrir de bouton « Désactiver » à un administrateur.
      expect(status.mandatory).toBe(true);
    });
  });

  describe('réinitialisation administrative', () => {
    it('efface tout et révoque toutes les sessions, sans exception', async () => {
      const { service, rows, sessionsDestroyed } = harness(
        enabledRow('A'.repeat(32)),
      );

      await service.resetForUser(USER_ID);

      expect(rows.userTwoFactor).toBeNull();
      // `except` non renseigné : même la session qui a déclenché l'opération
      // tombe — un administrateur réinitialisé doit repasser par
      // `/admin/securite`.
      expect(sessionsDestroyed).toEqual([
        { userId: USER_ID, except: undefined },
      ]);
    });
  });
});

describe('TwoFactorService — limitation des tentatives', () => {
  it('refuse la confirmation quand le compteur du compte est saturé', async () => {
    // Un enrôlement bien en attente, mais cinq tentatives déjà brûlées : la
    // limite doit l'emporter avant même la vérification du code.
    const pending: TwoFactorRow = {
      userId: USER_ID,
      secretEncrypted: encryption.encryptWith(
        'TOTP_ENCRYPTION_KEY',
        'A'.repeat(32),
      ),
      enabled: false,
      confirmedAt: null,
      lastAcceptedCounter: null,
    };
    const { service } = harness(pending, true);

    await expect(
      service.confirmEnrollment(USER_ID, EMAIL, '000000'),
    ).rejects.toThrow(HttpException);
  });
});

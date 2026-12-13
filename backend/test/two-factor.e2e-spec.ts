import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter';
import { validationExceptionFactory } from '@common/validation/validation-exception.factory';
import { MailService } from '@modules/mail/mail.service';
import { TwoFactorService } from '@modules/auth/two-factor.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { extractLoginOtp, fakeMailService } from './support/fake-mail';
import { resetTestUsers } from './support/reset-test-users';
import {
  enrollTotp,
  loginWithTotp,
  resetTotpCounter,
  totpCodeFor,
} from './support/two-factor';

const ORIGIN = 'http://localhost:3000';
/** Préfixe dédié : nettoyé intégralement en fin de suite, sans toucher au seed. */
const EMAIL_DOMAIN = '@totp.e2e.test';
const PASSWORD = 'MotDePasse1';

/** Corps de réponse, typés : `response.body` est un `any` que le lint refuse. */
interface EnrollmentBody {
  qrCodeDataUrl: string;
  manualEntryKey: string;
}
interface RecoveryCodesBody {
  recoveryCodes: string[];
}
interface StatusBody {
  enabled: boolean;
  confirmedAt: string | null;
  mandatory: boolean;
  required: boolean;
  recoveryCodes: { total: number; remaining: number };
}
interface LoginBody {
  status: string;
  email?: string;
}
interface MeBody {
  twoFactorEnabled: boolean;
  twoFactorRequired: boolean;
}
interface ErrorBody {
  code?: string;
  message?: string;
}

/** Lit le corps d'une réponse supertest sous le type attendu. */
function bodyOf<T>(response: request.Response): T {
  return response.body as T;
}

/**
 * Double authentification TOTP, de bout en bout, sur la base réellement migrée.
 *
 * Ces scénarios ne peuvent pas se simuler : ils dépendent du schéma (les trois
 * nouvelles tables et leurs contraintes), du chiffrement réel du secret, de la
 * limitation des tentatives qui vit en base, et de la mécanique de cookies
 * d'Express. Les tester sur des doublures ne prouverait que la cohérence des
 * doublures entre elles.
 *
 * Couvre les douze scénarios exigés au §6 du brief.
 */
describe('Double authentification TOTP (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const mail = fakeMailService();

  /** Inscrit un compte, confirme son adresse, et renvoie son identifiant. */
  const createVerifiedUser = async (email: string): Promise<string> => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .set('Origin', ORIGIN)
      .send({
        firstName: 'Jeanne',
        lastName: 'Kimbangu',
        email,
        password: PASSWORD,
        passwordConfirmation: PASSWORD,
        acceptTerms: true,
      })
      .expect(201);

    const user = await prisma.user.update({
      where: { email },
      data: { emailVerifiedAt: new Date() },
      select: { id: true },
    });

    return user.id;
  };

  /** Promeut un compte au rôle plateforme `admin`. */
  const grantAdmin = async (email: string): Promise<void> => {
    const [user, role] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } }),
      prisma.role.findUniqueOrThrow({
        where: { name: 'admin' },
        select: { id: true },
      }),
    ]);
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      create: { userId: user.id, roleId: role.id },
      update: {},
    });
  };

  /** Agent connecté par mot de passe + code e-mail (compte sans TOTP). */
  const loginWithEmailOtp = async (
    email: string,
  ): Promise<ReturnType<typeof request.agent>> => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD })
      .expect(200);

    const message = [...mail.sent].reverse().find((sent) => sent.to === email);
    if (!message) {
      throw new Error(`Aucun code de connexion envoyé à ${email}.`);
    }

    await agent
      .post('/auth/login/otp')
      .set('Origin', ORIGIN)
      .send({ email, code: extractLoginOtp(message.html) })
      .expect(200);

    return agent;
  };

  /** Démarre un enrôlement sur une session déjà ouverte. */
  const startEnrollment = async (
    agent: ReturnType<typeof request.agent>,
  ): Promise<EnrollmentBody> =>
    bodyOf<EnrollmentBody>(
      await agent.post('/auth/me/2fa').set('Origin', ORIGIN).expect(200),
    );

  /**
   * Active la 2FA par le parcours réel (enrôlement puis confirmation) et
   * renvoie le secret et les codes de récupération remis.
   */
  const activateTwoFactor = async (
    email: string,
  ): Promise<{ codes: string[]; secret: string }> => {
    const agent = await loginWithEmailOtp(email);
    const enrollment = await startEnrollment(agent);
    const confirmed = bodyOf<RecoveryCodesBody>(
      await agent
        .post('/auth/me/2fa/confirm')
        .set('Origin', ORIGIN)
        .send({ code: totpCodeFor(enrollment.manualEntryKey) })
        .expect(200),
    );

    return {
      codes: confirmed.recoveryCodes,
      secret: enrollment.manualEntryKey,
    };
  };

  /** Mot de passe saisi, second facteur en attente. */
  const startLogin = async (
    email: string,
  ): Promise<ReturnType<typeof request.agent>> => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD })
      .expect(200);
    return agent;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MailService)
      .useValue(mail)
      .compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: validationExceptionFactory,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);
    await prisma.loginAttempt.deleteMany({});
    await resetTestUsers(prisma, EMAIL_DOMAIN);
  });

  afterAll(async () => {
    await resetTestUsers(prisma, EMAIL_DOMAIN);
    await prisma.loginAttempt.deleteMany({});
    await app.close();
  });

  beforeEach(async () => {
    // Les compteurs de limitation sont partagés par compte et par IP : sans
    // cette remise à zéro, le test des limites ferait échouer les suivants.
    await prisma.loginAttempt.deleteMany({});
  });

  // -----------------------------------------------------------------
  // §6 — activation réussie, code incorrect, code expiré
  // -----------------------------------------------------------------

  describe('activation', () => {
    it('n’active rien tant que le premier code n’est pas vérifié', async () => {
      const email = `activation${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const agent = await loginWithEmailOtp(email);

      const enrollment = await startEnrollment(agent);
      expect(enrollment.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
      expect(enrollment.manualEntryKey).toMatch(/^[A-Z2-7]{32}$/);

      // La ligne existe, mais la protection n'est pas active.
      const row = await prisma.userTwoFactor.findUniqueOrThrow({
        where: { userId },
      });
      expect(row.enabled).toBe(false);
      expect(row.confirmedAt).toBeNull();

      const status = bodyOf<StatusBody>(
        await agent.get('/auth/me/2fa').expect(200),
      );
      expect(status.enabled).toBe(false);
    });

    it('ne stocke jamais le secret en clair en base', async () => {
      const email = `secret-chiffre${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const agent = await loginWithEmailOtp(email);

      const enrollment = await startEnrollment(agent);

      const row = await prisma.userTwoFactor.findUniqueOrThrow({
        where: { userId },
      });
      expect(row.secretEncrypted).not.toContain(enrollment.manualEntryKey);
      // Chiffré AES-256-GCM, donc du base64, jamais du base32 lisible.
      expect(row.secretEncrypted).toMatch(/^[A-Za-z0-9+/=]+$/);
    });

    it('active la protection et remet dix codes de récupération hachés', async () => {
      const email = `confirmation${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);

      const { codes } = await activateTwoFactor(email);

      expect(codes).toHaveLength(10);
      for (const code of codes) {
        expect(code).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
      }

      const row = await prisma.userTwoFactor.findUniqueOrThrow({
        where: { userId },
      });
      expect(row.enabled).toBe(true);
      expect(row.confirmedAt).not.toBeNull();

      const stored = await prisma.twoFactorRecoveryCode.findMany({
        where: { userId },
      });
      expect(stored).toHaveLength(10);
      for (const entry of stored) {
        expect(entry.codeHash).toMatch(/^[0-9a-f]{64}$/);
        expect(codes).not.toContain(entry.codeHash);
      }
    });

    it('refuse un code incorrect et laisse la protection inactive', async () => {
      const email = `code-faux${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const agent = await loginWithEmailOtp(email);
      await startEnrollment(agent);

      await agent
        .post('/auth/me/2fa/confirm')
        .set('Origin', ORIGIN)
        .send({ code: '000000' })
        .expect(401);

      const row = await prisma.userTwoFactor.findUniqueOrThrow({
        where: { userId },
      });
      expect(row.enabled).toBe(false);
    });

    it('refuse un code expiré, hors de la fenêtre de tolérance', async () => {
      const email = `code-expire${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const agent = await loginWithEmailOtp(email);
      const enrollment = await startEnrollment(agent);

      // Le code de l'intervalle d'il y a cinq minutes : valide à l'époque,
      // très largement hors de la fenêtre de ±30 secondes aujourd'hui.
      jest.useFakeTimers().setSystemTime(Date.now() - 5 * 60 * 1000);
      const stale = totpCodeFor(enrollment.manualEntryKey);
      jest.useRealTimers();

      await agent
        .post('/auth/me/2fa/confirm')
        .set('Origin', ORIGIN)
        .send({ code: stale })
        .expect(401);
    });

    it('ne renvoie jamais le secret une fois l’enrôlement confirmé', async () => {
      const email = `secret-apres${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const { secret } = await activateTwoFactor(email);

      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);

      const status = await agent.get('/auth/me/2fa').expect(200);
      expect(JSON.stringify(status.body)).not.toContain(secret);
      expect(status.body).toEqual({
        enabled: true,
        confirmedAt: expect.any(String) as unknown,
        mandatory: false,
        required: false,
        recoveryCodes: { total: 10, remaining: 10 },
      });

      const me = await agent.get('/auth/me').expect(200);
      expect(JSON.stringify(me.body)).not.toContain(secret);
      expect(bodyOf<MeBody>(me).twoFactorEnabled).toBe(true);
    });
  });

  // -----------------------------------------------------------------
  // §6 — connexion avec et sans 2FA, réutilisation, expiration de l'étape
  // -----------------------------------------------------------------

  describe('connexion', () => {
    it('demande le code e-mail pour un compte sans TOTP', async () => {
      const email = `sans-totp${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);

      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .set('Origin', ORIGIN)
        .send({ email, password: PASSWORD })
        .expect(200);

      // Le mécanisme existant reste en place pour les comptes non migrés.
      expect(response.body).toEqual({ status: 'otp_required', email });
    });

    it('demande le code TOTP, sans e-mail ni session, pour un compte protégé', async () => {
      const email = `avec-totp${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);
      const envoyesAvant = mail.sent.length;

      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .set('Origin', ORIGIN)
        .send({ email, password: PASSWORD })
        .expect(200);

      expect(response.body).toEqual({ status: 'totp_required' });
      // Aucun code e-mail : le TOTP le remplace.
      expect(mail.sent.length).toBe(envoyesAvant);

      const setCookie = response.headers['set-cookie'] as
        string | string[] | undefined;
      const cookies: string[] = [setCookie ?? []].flat();
      // Aucune session à ce stade — l'exigence centrale du brief.
      expect(
        cookies.some((cookie) => cookie.startsWith('gebook_session=')),
      ).toBe(false);
      expect(
        cookies.some((cookie) => cookie.startsWith('gebook_pending_login=')),
      ).toBe(true);
      // Le jeton de l'étape intermédiaire ne fuit pas dans le corps.
      expect(JSON.stringify(response.body)).not.toContain('pending');

      // Et le code mène bien à une session.
      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);
      await agent.get('/auth/me').expect(200);
    });

    it('refuse un mot de passe correct avec un code TOTP faux', async () => {
      const email = `totp-faux${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      await enrollTotp(prisma, email);

      const agent = await startLogin(email);
      await agent
        .post('/auth/login/totp')
        .set('Origin', ORIGIN)
        .send({ code: '000000' })
        .expect(401);

      await agent.get('/auth/me').expect(401);
    });

    it('refuse la réutilisation d’un code TOTP déjà accepté', async () => {
      const email = `totp-rejeu${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);
      const code = totpCodeFor(secret);

      const premier = await startLogin(email);
      await premier
        .post('/auth/login/totp')
        .set('Origin', ORIGIN)
        .send({ code })
        .expect(200);

      // Même code : encore valide dans le temps, mais déjà consommé.
      const second = await startLogin(email);
      await second
        .post('/auth/login/totp')
        .set('Origin', ORIGIN)
        .send({ code })
        .expect(401);
    });

    it('refuse un code sans étape intermédiaire (mot de passe jamais fourni)', async () => {
      const email = `sans-etape${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);

      // Un code parfaitement valide ne suffit pas : le couplage au mot de passe
      // n'est pas seulement déclaratif.
      await request(app.getHttpServer())
        .post('/auth/login/totp')
        .set('Origin', ORIGIN)
        .send({ code: totpCodeFor(secret) })
        .expect(401);
    });

    it('refuse un code après expiration de l’étape intermédiaire', async () => {
      const email = `etape-expiree${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);

      const agent = await startLogin(email);

      // Expiration forcée plutôt que cinq minutes d'attente.
      await prisma.pendingLogin.updateMany({
        where: { userId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      await agent
        .post('/auth/login/totp')
        .set('Origin', ORIGIN)
        .send({ code: totpCodeFor(secret) })
        .expect(401);

      // L'étape expirée est purgée au passage.
      expect(await prisma.pendingLogin.count({ where: { userId } })).toBe(0);
    });

    it('rend l’étape intermédiaire inutilisable après succès (usage unique)', async () => {
      const email = `etape-unique${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);

      const agent = await startLogin(email);
      await agent
        .post('/auth/login/totp')
        .set('Origin', ORIGIN)
        .send({ code: totpCodeFor(secret) })
        .expect(200);

      expect(await prisma.pendingLogin.count({ where: { userId } })).toBe(0);
    });
  });

  // -----------------------------------------------------------------
  // §6 — codes de récupération
  // -----------------------------------------------------------------

  describe('codes de récupération', () => {
    it('permet de se connecter avec un code de récupération', async () => {
      const email = `recup-ok${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const { codes } = await activateTwoFactor(email);

      const agent = await startLogin(email);
      await agent
        .post('/auth/login/recovery-code')
        .set('Origin', ORIGIN)
        .send({ code: codes[0] })
        .expect(200);

      await agent.get('/auth/me').expect(200);
    });

    it('refuse la réutilisation d’un code de récupération', async () => {
      const email = `recup-rejeu${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const { codes } = await activateTwoFactor(email);

      const premier = await startLogin(email);
      await premier
        .post('/auth/login/recovery-code')
        .set('Origin', ORIGIN)
        .send({ code: codes[0] })
        .expect(200);

      const second = await startLogin(email);
      await second
        .post('/auth/login/recovery-code')
        .set('Origin', ORIGIN)
        .send({ code: codes[0] })
        .expect(401);
    });

    it('décompte les codes restants', async () => {
      const email = `recup-compte${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const { codes } = await activateTwoFactor(email);

      const agent = await startLogin(email);
      await agent
        .post('/auth/login/recovery-code')
        .set('Origin', ORIGIN)
        .send({ code: codes[0] })
        .expect(200);

      const status = bodyOf<StatusBody>(
        await agent.get('/auth/me/2fa').expect(200),
      );
      expect(status.recoveryCodes).toEqual({ total: 10, remaining: 9 });
    });

    it('invalide les anciens codes à la régénération', async () => {
      const email = `recup-regen${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const { codes, secret } = await activateTwoFactor(email);

      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);
      // La connexion vient de consommer l'intervalle courant ; la régénération
      // exige un code à son tour, dans la même fenêtre de 30 secondes.
      await resetTotpCounter(prisma, email);

      const regenerated = bodyOf<RecoveryCodesBody>(
        await agent
          .post('/auth/me/2fa/recovery-codes')
          .set('Origin', ORIGIN)
          .send({ password: PASSWORD, code: totpCodeFor(secret) })
          .expect(200),
      );

      expect(regenerated.recoveryCodes).toHaveLength(10);
      expect(regenerated.recoveryCodes).not.toEqual(codes);

      // Un ancien code ne vaut plus rien.
      const ancien = await startLogin(email);
      await ancien
        .post('/auth/login/recovery-code')
        .set('Origin', ORIGIN)
        .send({ code: codes[1] })
        .expect(401);
    });
  });

  // -----------------------------------------------------------------
  // §6 — désactivation, accès administrateur, limitation, sessions
  // -----------------------------------------------------------------

  describe('désactivation', () => {
    it('désactive avec mot de passe et code valides, et révoque les autres sessions', async () => {
      const email = `desactivation${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);

      // Deux sessions : celle qui agit, et une autre à révoquer.
      const autre = request.agent(app.getHttpServer());
      await loginWithTotp(autre, prisma, ORIGIN, email, secret);
      await autre.get('/auth/me').expect(200);

      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);

      // Même raison que pour la régénération : la connexion a déjà consommé
      // l'intervalle courant.
      await resetTotpCounter(prisma, email);

      await agent
        .post('/auth/me/2fa/disable')
        .set('Origin', ORIGIN)
        .send({ password: PASSWORD, code: totpCodeFor(secret) })
        .expect(204);

      expect(await prisma.userTwoFactor.count({ where: { userId } })).toBe(0);
      expect(
        await prisma.twoFactorRecoveryCode.count({ where: { userId } }),
      ).toBe(0);

      // La session qui a agi survit, l'autre est fermée.
      await agent.get('/auth/me').expect(200);
      await autre.get('/auth/me').expect(401);

      // Et le compte retombe sur le code e-mail.
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .set('Origin', ORIGIN)
        .send({ email, password: PASSWORD })
        .expect(200);
      expect(bodyOf<LoginBody>(response).status).toBe('otp_required');
    });

    it('refuse la désactivation sans le mot de passe', async () => {
      const email = `desactivation-mdp${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);

      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);

      await agent
        .post('/auth/me/2fa/disable')
        .set('Origin', ORIGIN)
        .send({ password: 'MauvaisMotDePasse1', code: totpCodeFor(secret) })
        .expect(401);

      expect(await prisma.userTwoFactor.count({ where: { userId } })).toBe(1);
    });

    it('refuse la désactivation sans code valide', async () => {
      const email = `desactivation-code${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);

      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);

      await agent
        .post('/auth/me/2fa/disable')
        .set('Origin', ORIGIN)
        .send({ password: PASSWORD, code: '000000' })
        .expect(401);

      expect(await prisma.userTwoFactor.count({ where: { userId } })).toBe(1);
    });
  });

  describe('obligation administrateur (brief §2.4)', () => {
    it('bloque l’administration d’un administrateur sans 2FA, avec un code exploitable', async () => {
      const email = `admin-sans-2fa${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      await grantAdmin(email);

      const agent = await loginWithEmailOtp(email);

      // La session existe — l'administrateur doit pouvoir atteindre le parcours
      // de configuration — mais l'administration lui reste fermée.
      const me = bodyOf<MeBody>(await agent.get('/auth/me').expect(200));
      expect(me.twoFactorRequired).toBe(true);

      const refus = await agent.get('/admin/categories').expect(403);
      expect(bodyOf<ErrorBody>(refus).code).toBe('two_factor_required');
    });

    it('ouvre l’administration une fois la 2FA activée', async () => {
      const email = `admin-avec-2fa${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      await grantAdmin(email);
      const secret = await enrollTotp(prisma, email);

      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);

      const me = bodyOf<MeBody>(await agent.get('/auth/me').expect(200));
      expect(me.twoFactorEnabled).toBe(true);
      expect(me.twoFactorRequired).toBe(false);

      await agent.get('/admin/categories').expect(200);
    });

    it('refuse à un administrateur de désactiver sa 2FA', async () => {
      const email = `admin-desactivation${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      await grantAdmin(email);
      const secret = await enrollTotp(prisma, email);

      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);

      await agent
        .post('/auth/me/2fa/disable')
        .set('Origin', ORIGIN)
        .send({ password: PASSWORD, code: totpCodeFor(secret) })
        .expect(400);

      expect(await prisma.userTwoFactor.count({ where: { userId } })).toBe(1);
    });
  });

  describe('limitation des tentatives', () => {
    it('bloque après cinq codes faux, puis refuse même le bon code', async () => {
      const email = `limite-totp${EMAIL_DOMAIN}`;
      await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);

      const agent = await startLogin(email);

      for (let attempt = 0; attempt < 5; attempt += 1) {
        await agent
          .post('/auth/login/totp')
          .set('Origin', ORIGIN)
          .send({ code: '000000' })
          .expect(401);
      }

      // Sixième tentative : la limite l'emporte, et même un code valide est
      // refusé — c'est bien le compte qui est protégé, pas la seule saisie.
      await agent
        .post('/auth/login/totp')
        .set('Origin', ORIGIN)
        .send({ code: totpCodeFor(secret) })
        .expect(429);
    });
  });

  describe('invalidation des sessions après changement de sécurité', () => {
    it('ferme toutes les sessions après une réinitialisation administrative', async () => {
      const email = `reset-admin${EMAIL_DOMAIN}`;
      const userId = await createVerifiedUser(email);
      const secret = await enrollTotp(prisma, email);

      const agent = request.agent(app.getHttpServer());
      await loginWithTotp(agent, prisma, ORIGIN, email, secret);
      await agent.get('/auth/me').expect(200);

      // Ce que fait la commande CLI `2fa:reset`, par le même service.
      await app.get(TwoFactorService).resetForUser(userId);

      // Aucune session ne survit, pas même celle qui était active.
      await agent.get('/auth/me').expect(401);
      expect(await prisma.session.count({ where: { userId } })).toBe(0);
      expect(await prisma.userTwoFactor.count({ where: { userId } })).toBe(0);

      // Et le compte repart du code e-mail, donc d'un enrôlement vierge.
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .set('Origin', ORIGIN)
        .send({ email, password: PASSWORD })
        .expect(200);
      expect(bodyOf<LoginBody>(response).status).toBe('otp_required');
    });
  });
});

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter';
import { validationExceptionFactory } from '@common/validation/validation-exception.factory';
import { MailService } from '@modules/mail/mail.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { fakeMailService } from './support/fake-mail';
import { verifyAndLogin } from './support/verify-and-login';
import { resetTestUsers } from './support/reset-test-users';
import { enrollTotpForUser } from './support/two-factor';

const ORIGIN = 'http://localhost:3000';

/**
 * Prestataire sans pilote installé, créé et détruit par cette suite.
 *
 * Le catalogue ne contient plus que « fake » et « saspay », tous deux pourvus
 * d'un pilote : le cas « annoncé en base, absent du code » n'a plus de fixture
 * dans le seed. Il reste pourtant le plus important à vérifier — c'est lui qui
 * garantit qu'un prestataire sans pilote est signalé honnêtement plutôt que
 * présenté comme utilisable. La suite s'en fabrique donc un, au lieu de
 * dépendre d'un reliquat du seed.
 */
const NO_DRIVER_CODE = 'e2e_no_driver';
const EMAIL_DOMAIN = '@paymentproviders.e2e.test';

/**
 * Superadmin → Paramètres → Paiements (Phase 2). Vérifie ce que le brief exige
 * explicitement : jamais de secret exposé, sandbox/production visible, un vrai
 * test de connectivité (pas fabriqué) pour un prestataire sans pilote installé.
 */
describe('Superadmin — Prestataires de paiement (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let adminAgent: ReturnType<typeof request.agent>;
  let readerAgent: ReturnType<typeof request.agent>;

  const register = async (
    agent: ReturnType<typeof request.agent>,
    email: string,
  ): Promise<void> => {
    await agent
      .post('/auth/register')
      .set('Origin', ORIGIN)
      .send({
        firstName: 'Test',
        lastName: 'PaymentProviders',
        email,
        password: 'MotDePasse1',
        passwordConfirmation: 'MotDePasse1',
        acceptTerms: true,
      })
      .expect(201);
    await verifyAndLogin(agent, prisma, ORIGIN, email, mail.sent);
  };

  const mail = fakeMailService();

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
    await resetTestUsers(prisma, EMAIL_DOMAIN);

    adminAgent = request.agent(app.getHttpServer());
    readerAgent = request.agent(app.getHttpServer());

    const adminEmail = `admin${EMAIL_DOMAIN}`;
    const readerEmail = `lecteur${EMAIL_DOMAIN}`;
    await register(adminAgent, adminEmail);
    await register(readerAgent, readerEmail);

    const adminRole = await prisma.role.findUniqueOrThrow({
      where: { name: 'admin' },
    });
    const adminUser = await prisma.user.findUniqueOrThrow({
      where: { email: adminEmail },
    });
    await prisma.userRole.create({
      data: { userId: adminUser.id, roleId: adminRole.id },
    });
    // Le second facteur est obligatoire pour un administrateur (brief §2.4) :
    // sans cette ligne, `RolesGuard` refuserait toutes les routes
    // d'administration de cette suite avec un 403 `two_factor_required`.
    await enrollTotpForUser(prisma, adminUser.id);

    await prisma.paymentProvider.upsert({
      where: { code: NO_DRIVER_CODE },
      update: { deletedAt: null, status: 'inactive' },
      create: {
        code: NO_DRIVER_CODE,
        name: 'Prestataire sans pilote (e2e)',
        driver: 'DriverQuiNExistePas',
        status: 'inactive',
      },
    });
  });

  afterAll(async () => {
    await resetTestUsers(prisma, EMAIL_DOMAIN);
    // Les tests « configuration »/« default » ci-dessous écrivent dans la
    // base de développement partagée (pas de base e2e isolée pour cette
    // suite) : on efface ce qu'ils y ont laissé pour que la suite reste
    // rejouable sans dérive d'un run à l'autre.
    await prisma.paymentProviderCredential.deleteMany({
      where: { provider: { code: 'saspay' } },
    });
    await prisma.setting
      .update({
        where: { settingKey: 'default_payment_provider' },
        data: { settingValue: 'fake' },
      })
      .catch(() => undefined);
    await prisma.paymentProvider
      .delete({ where: { code: NO_DRIVER_CODE } })
      .catch(() => undefined);
    await app.close();
  });

  it('refuse un lecteur non-admin', async () => {
    await readerAgent
      .get('/admin/payment-providers')
      .set('Origin', ORIGIN)
      .expect(403);
  });

  it('liste les prestataires sans jamais exposer de secret', async () => {
    const response = await adminAgent
      .get('/admin/payment-providers')
      .set('Origin', ORIGIN)
      .expect(200);

    const providers = (
      response.body as { data: Array<Record<string, unknown>> }
    ).data;
    expect(providers.length).toBeGreaterThan(0);

    // Chaque ligne n'expose que ce jeu de champs exact : rien qui ressemble à
    // un secret ne peut s'y glisser sans que ce test échoue (`missingFields`
    // ne contient que des LIBELLÉS, `credentialFields` ne porte que
    // `hasValue`, jamais une valeur).
    const EXPECTED_KEYS = new Set([
      'code',
      'name',
      'environment',
      'status',
      'supportsMobileMoney',
      'supportsCard',
      'supportsRefund',
      'supportsPayout',
      'priority',
      'payinDriverInstalled',
      'payoutDriverInstalled',
      'configured',
      'missingFields',
      'credentialFields',
      'isDefault',
    ]);
    for (const provider of providers) {
      expect(new Set(Object.keys(provider))).toEqual(EXPECTED_KEYS);
      for (const field of provider.credentialFields as Array<
        Record<string, unknown>
      >) {
        expect(new Set(Object.keys(field))).toEqual(
          new Set([
            'key',
            'label',
            'secret',
            'required',
            'envFallback',
            'hasValue',
          ]),
        );
      }
    }

    const fake = providers.find((p) => p.code === 'fake');
    expect(fake).toMatchObject({
      status: 'active',
      environment: 'sandbox',
      payinDriverInstalled: true,
      payoutDriverInstalled: true,
      configured: true,
      missingFields: [],
      credentialFields: [],
    });

    // Les deux pilotes SasPay sont installés, mais le prestataire reste
    // incomplet tant qu'aucun identifiant n'a été fourni dans cet
    // environnement de test (`test-env.ts` neutralise les replis `.env`).
    const saspay = providers.find((p) => p.code === 'saspay');
    expect(saspay).toMatchObject({
      status: 'active',
      payinDriverInstalled: true,
      payoutDriverInstalled: true,
      configured: false,
    });
    expect(saspay?.missingFields).toEqual(
      expect.arrayContaining(['Clé API (sk_test_... ou sk_live_...)']),
    );

    // Un prestataire sans pilote est signalé comme tel, jamais fabriqué.
    const noDriver = providers.find((p) => p.code === NO_DRIVER_CODE);
    expect(noDriver).toMatchObject({
      status: 'inactive',
      payinDriverInstalled: false,
      credentialFields: [],
    });
  });

  it('teste réellement la connexion du prestataire de simulation', async () => {
    const response = await adminAgent
      .post('/admin/payment-providers/fake/test-connection')
      .set('Origin', ORIGIN)
      .expect(200);

    expect(response.body).toMatchObject({
      code: 'fake',
      payin: { ok: true },
      payout: { ok: true },
    });
  });

  it('rapporte honnêtement l’absence de pilote pour un prestataire non implémenté', async () => {
    const response = await adminAgent
      .post(`/admin/payment-providers/${NO_DRIVER_CODE}/test-connection`)
      .set('Origin', ORIGIN)
      .expect(200);

    const body = response.body as {
      payin: { ok: boolean; detail: string };
    };
    expect(body.payin.ok).toBe(false);
    expect(body.payin.detail).toContain('aucun pilote');
  });

  it('renvoie 404 pour un code de prestataire inconnu', async () => {
    await adminAgent
      .post('/admin/payment-providers/does-not-exist/test-connection')
      .set('Origin', ORIGIN)
      .expect(404);
  });

  it('enregistre des identifiants chiffrés sans jamais les renvoyer en clair, et n’efface pas un champ laissé vide', async () => {
    const first = await adminAgent
      .put('/admin/payment-providers/saspay/configuration')
      .set('Origin', ORIGIN)
      .send({
        credentials: {
          apiKey: 'sk_test_jeton-de-test-e2e',
          webhookSecret: 'whsec-de-test-e2e',
          country: 'CG',
        },
        priority: 9,
        environment: 'production',
      })
      .expect(200);

    expect(JSON.stringify(first.body)).not.toContain('jeton-de-test-e2e');
    expect(JSON.stringify(first.body)).not.toContain('whsec-de-test-e2e');
    expect(first.body).toMatchObject({
      configured: true,
      priority: 9,
      environment: 'production',
    });

    const stored = await prisma.paymentProviderCredential.findFirstOrThrow({
      where: { provider: { code: 'saspay' }, key: 'apiKey' },
    });
    expect(stored.valueEncrypted).not.toContain('jeton-de-test-e2e');

    // Un champ absent de la requête suivante doit laisser l'identifiant et
    // l'environnement existants intacts — jamais réinitialisés faute d'être
    // jamais réaffichés/renvoyés dans le corps de cette seconde requête.
    const second = await adminAgent
      .put('/admin/payment-providers/saspay/configuration')
      .set('Origin', ORIGIN)
      .send({ priority: 4 })
      .expect(200);

    expect(second.body).toMatchObject({
      configured: true,
      priority: 4,
      environment: 'production',
    });

    // Repli explicite sur sandbox pour laisser la base de développement
    // partagée dans le même état qu'avant ce test (voir afterAll).
    await adminAgent
      .put('/admin/payment-providers/saspay/configuration')
      .set('Origin', ORIGIN)
      .send({ environment: 'sandbox' })
      .expect(200);
  });

  it('désigne un prestataire configuré par défaut, et refuse celui qui ne l’est pas', async () => {
    await adminAgent
      .put(`/admin/payment-providers/${NO_DRIVER_CODE}/default`)
      .set('Origin', ORIGIN)
      .expect(400);

    const response = await adminAgent
      .put('/admin/payment-providers/saspay/default')
      .set('Origin', ORIGIN)
      .expect(200);

    expect(response.body).toMatchObject({ code: 'saspay', isDefault: true });

    const list = await adminAgent
      .get('/admin/payment-providers')
      .set('Origin', ORIGIN)
      .expect(200);
    const providers = (
      list.body as { data: Array<{ code: string; isDefault: boolean }> }
    ).data;
    expect(providers.find((p) => p.code === 'fake')?.isDefault).toBe(false);
    expect(providers.find((p) => p.code === 'saspay')?.isDefault).toBe(true);
  });

  it('refuse de supprimer le prestataire actuellement par défaut', async () => {
    // « saspay » est devenu le prestataire par défaut au test précédent.
    await adminAgent
      .delete('/admin/payment-providers/saspay')
      .set('Origin', ORIGIN)
      .expect(400);
  });

  it('supprime un prestataire en douceur : retiré de la liste, jamais un vrai DELETE', async () => {
    await adminAgent
      .delete(`/admin/payment-providers/${NO_DRIVER_CODE}`)
      .set('Origin', ORIGIN)
      .expect(204);

    const stored = await prisma.paymentProvider.findUniqueOrThrow({
      where: { code: NO_DRIVER_CODE },
    });
    expect(stored.deletedAt).not.toBeNull();

    const list = await adminAgent
      .get('/admin/payment-providers')
      .set('Origin', ORIGIN)
      .expect(200);
    const providers = (list.body as { data: Array<{ code: string }> }).data;
    expect(providers.some((p) => p.code === NO_DRIVER_CODE)).toBe(false);

    // Toute action admin sur un prestataire supprimé se comporte comme s'il
    // n'existait plus — même filtre `deletedAt: null` que `list()`.
    await adminAgent
      .patch(`/admin/payment-providers/${NO_DRIVER_CODE}/status`)
      .set('Origin', ORIGIN)
      .send({ status: 'active' })
      .expect(404);
  });

  it('renvoie 404 en supprimant un prestataire déjà supprimé ou inconnu', async () => {
    await adminAgent
      .delete(`/admin/payment-providers/${NO_DRIVER_CODE}`)
      .set('Origin', ORIGIN)
      .expect(404);

    await adminAgent
      .delete('/admin/payment-providers/does-not-exist')
      .set('Origin', ORIGIN)
      .expect(404);
  });
});

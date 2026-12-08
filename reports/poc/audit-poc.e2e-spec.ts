/**
 * Preuves de concept de l'audit GeBook (lecture seule sur le code applicatif).
 *
 * Ce fichier N'EST PAS rattaché à la suite e2e du dépôt (il vit sous `reports/poc/`).
 * Il s'exécute uniquement contre une base PostgreSQL JETABLE, avec des données
 * synthétiques et le pilote de paiement factice `fake` (aucun paiement réel) :
 *
 *   cd backend
 *   STORAGE_DRIVER=local DATABASE_URL=<base jetable> \
 *     pnpm exec jest --config ../reports/poc/jest-poc.json
 *
 * Chaque `it` AFFIRME LE COMPORTEMENT ACTUEL (défectueux) du code : un test vert
 * signifie « le défaut est reproduit ». Après correction, ces tests doivent être
 * inversés (ils deviennent des tests de non-régression).
 */
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../../backend/src/app.module';
import { HttpExceptionFilter } from '../../backend/src/common/filters/http-exception.filter';
import { validationExceptionFactory } from '../../backend/src/common/validation/validation-exception.factory';
import { FakePaymentDriver } from '../../backend/src/modules/payments/drivers/fake-payment.driver';
import { CommissionsService } from '../../backend/src/modules/commissions/commissions.service';
import { MailService } from '../../backend/src/modules/mail/mail.service';
import { PrismaService } from '../../backend/src/prisma/prisma.service';
import { adminPrismaProxy } from '../../backend/test/support/admin-db';
import {
  extractLoginOtp,
  fakeMailService,
} from '../../backend/test/support/fake-mail';
import { verifyAndLogin } from '../../backend/test/support/verify-and-login';

const ORIGIN = 'http://localhost:3000';
const DOMAIN = '@audit.poc.test';
const PRICE = '15000.00';
const PRICE_MINOR = 1500000;
const RUN = randomUUID().slice(0, 8);

type Agent = ReturnType<typeof request.agent>;

describe('AUDIT POC — défauts reproduits', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let db: PrismaService;
  let fake: FakePaymentDriver;
  let admin: Agent;
  let readerA: Agent;
  let readerB: Agent;
  let formatId: string;
  let workId: string;
  let tenantId: string;
  let evt = 0;
  const mail = fakeMailService();

  const register = async (agent: Agent, email: string): Promise<string> => {
    await agent
      .post('/auth/register')
      .set('Origin', ORIGIN)
      .send({
        firstName: 'Poc',
        lastName: 'Audit',
        email,
        password: 'MotDePasse1',
        passwordConfirmation: 'MotDePasse1',
        acceptTerms: true,
      })
      .expect(201);
    await verifyAndLogin(agent, prisma, ORIGIN, email, mail.sent);
    return (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
  };

  const body = (o: Record<string, unknown>): Buffer =>
    Buffer.from(
      JSON.stringify({
        eventId: `evt_poc_${RUN}_${(evt += 1)}`,
        status: 'successful',
        amountMinor: PRICE_MINOR,
        feeMinor: 0,
        paymentMethod: 'mobile_money',
        ...o,
      }),
      'utf8',
    );

  const hook = (raw: Buffer): request.Test =>
    request(app.getHttpServer())
      .post('/webhooks/fake')
      .set('Content-Type', 'application/json')
      .set(fake.signWebhook(raw))
      .send(raw.toString('utf8'));

  const newOrder = async (agent: Agent, fid = formatId): Promise<string> =>
    (
      (
        await agent
          .post('/orders')
          .set('Origin', ORIGIN)
          .send({ items: [{ workFormatId: fid, quantity: 1 }] })
          .expect(201)
      ).body as { orderNumber: string }
    ).orderNumber;

  const pay = async (
    agent: Agent,
    orderNumber: string,
  ): Promise<{ id: string; tx: string }> => {
    const res = await agent
      .post('/payments')
      .set('Origin', ORIGIN)
      .send({ orderNumber })
      .expect(201);
    const id = (res.body as { id: string }).id;
    const p = await db.payment.findUniqueOrThrow({ where: { id } });
    return { id, tx: p.providerTransactionId ?? '' };
  };

  beforeAll(async () => {
    const mod: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MailService)
      .useValue(mail)
      .compile();
    app = mod.createNestApplication({ rawBody: true });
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
    db = adminPrismaProxy(prisma);
    fake = app.get(FakePaymentDriver);

    admin = request.agent(app.getHttpServer());
    readerA = request.agent(app.getHttpServer());
    readerB = request.agent(app.getHttpServer());

    const adminEmail = `admin-${RUN}${DOMAIN}`;
    await register(admin, adminEmail);
    await register(readerA, `a-${RUN}${DOMAIN}`);
    await register(readerB, `b-${RUN}${DOMAIN}`);
    const role = await prisma.role.findUniqueOrThrow({
      where: { name: 'admin' },
    });
    const u = await prisma.user.findUniqueOrThrow({
      where: { email: adminEmail },
    });
    await prisma.userRole.create({ data: { userId: u.id, roleId: role.id } });

    const t = await admin
      .post('/tenants')
      .set('Origin', ORIGIN)
      .send({
        name: 'Audit POC',
        slug: `poc-${RUN}`,
        type: 'independent_author',
        acceptTerms: true,
      })
      .expect(201);
    tenantId = (t.body as { tenantId: string }).tenantId;
    const author = await admin
      .post('/admin/authors')
      .set('Origin', ORIGIN)
      .send({ penName: 'Auteur POC', slug: `poc-a-${RUN}`, status: 'active' })
      .expect(201);
    const work = await admin
      .post('/admin/works')
      .set('Origin', ORIGIN)
      .send({
        authorId: (author.body as { id: string }).id,
        translations: { fr: { title: 'Oeuvre POC' } },
        slug: `poc-w-${RUN}`,
        status: 'published',
      })
      .expect(201);
    workId = (work.body as { id: string }).id;
    const f = await admin
      .post(`/admin/works/${workId}/formats`)
      .set('Origin', ORIGIN)
      .send({ formatType: 'pdf', price: PRICE, deliveryType: 'digital_download' })
      .expect(201);
    formatId = (f.body as { id: string }).id;
  });

  afterAll(async () => {
    const uf = { user: { email: { endsWith: DOMAIN } } };
    await db.paymentEvent.deleteMany({
      where: { eventId: { startsWith: `evt_poc_${RUN}` } },
    });
    await db.saleDistribution.updateMany({
      where: { orderItem: { order: uf } },
      data: { payoutId: null },
    });
    await db.payout.deleteMany({ where: { tenantId } });
    await db.payment.deleteMany({ where: { order: uf } });
    await prisma.readerLibrary.deleteMany({ where: uf });
    await db.saleDistribution.deleteMany({
      where: { orderItem: { order: uf } },
    });
    await db.order.deleteMany({ where: uf });
    await db.work.deleteMany({ where: { slug: { startsWith: `poc-w-${RUN}` } } });
    await db.author.deleteMany({ where: { slug: { startsWith: `poc-a-${RUN}` } } });
    await db.tenantMember.deleteMany({ where: { tenantId } });
    await db.tenantTermsAcceptance.deleteMany({ where: { tenantId } });
    await db.tenant.deleteMany({ where: { id: tenantId } });
    await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
    await app.close();
  });

  // ---------------------------------------------------------------------
  it('POC-01 — annulation locale pendant un paiement en cours puis succès : argent encaissé, aucun accès', async () => {
    const orderNumber = await newOrder(readerA);
    const p = await pay(readerA, orderNumber);

    // Le lecteur annule sa commande (autorisé depuis awaiting_payment)...
    await readerA
      .post(`/orders/${orderNumber}/cancel`)
      .set('Origin', ORIGIN)
      .expect(200);

    // ... puis valide le paiement mobile money (webhook de succès authentique).
    await hook(body({ transactionId: p.tx })).expect(200);

    const order = await db.order.findUniqueOrThrow({ where: { orderNumber } });
    const pay1 = await db.payment.findUniqueOrThrow({ where: { id: p.id } });
    const lib = await db.readerLibrary.count({
      where: { orderItem: { orderId: order.id } },
    });
    const ev = await db.paymentEvent.findFirst({
      where: { paymentId: p.id },
      orderBy: { receivedAt: 'desc' },
    });

    expect(order.status).toBe('cancelled');
    expect(pay1.status).toBe('pending'); // jamais "successful" : l'argent n'est pas tracé
    expect(lib).toBe(0); // aucun accès
    expect(ev?.processingStatus).toBe('ignored');
  });

  // ---------------------------------------------------------------------
  it('POC-02 — double succès sur deux tentatives d’une même commande : 2e paiement bloqué en pending, événement orphelin, retry avalé', async () => {
    const orderNumber = await newOrder(readerB);
    const a = await pay(readerB, orderNumber);
    // Tentative A déclarée échouée (ex. timeout USSD côté opérateur)...
    await hook(body({ transactionId: a.tx, status: 'failed' })).expect(200);
    // ... le lecteur relance : tentative B.
    const b = await pay(readerB, orderNumber);

    // Le succès tardif de A arrive (mobile money : l'USSD a finalement abouti).
    await hook(body({ transactionId: a.tx })).expect(200);
    // Puis la tentative B aboutit aussi : le lecteur a été débité DEUX fois.
    const raw = body({ transactionId: b.tx });
    const second = await hook(raw);

    const pa = await db.payment.findUniqueOrThrow({ where: { id: a.id } });
    const pb = await db.payment.findUniqueOrThrow({ where: { id: b.id } });
    const order = await db.order.findUniqueOrThrow({ where: { orderNumber } });
    const lib = await db.readerLibrary.count({
      where: { orderItem: { orderId: order.id } },
    });
    const evtB = await db.paymentEvent.findFirst({
      where: { eventId: JSON.parse(raw.toString()).eventId },
    });

    expect(pa.status).toBe('successful');
    expect(order.status).toBe('paid');
    expect(lib).toBe(1);
    // Le 2e paiement n'est jamais enregistré comme encaissé : rollback complet.
    expect(second.status).toBeGreaterThanOrEqual(500);
    expect(pb.status).toBe('pending');
    expect(evtB?.processingStatus).toBe('received'); // bloqué, jamais "processed"

    // Le prestataire retente la même notification : elle est acquittée sans retraitement.
    const retry = await hook(raw);
    expect(retry.status).toBe(200);
    const pbAfter = await db.payment.findUniqueOrThrow({ where: { id: b.id } });
    expect(pbAfter.status).toBe('pending'); // jamais réconcilié
  });

  // ---------------------------------------------------------------------
  it('POC-03 — webhook dont le traitement échoue : la relance du prestataire est acquittée 200 sans être rejouée', async () => {
    const orderNumber = await newOrder(readerA);
    const p = await pay(readerA, orderNumber);
    const raw = body({ transactionId: p.tx });

    // Panne transitoire simulée : la table reader_library refuse l'écriture une fois.
    // Erreur à l'intérieur de la transaction applyOutcome (ici : gel des commissions).
    const spy = jest
      .spyOn(app.get(CommissionsService), 'freezeForOrder')
      .mockRejectedValueOnce(new Error('simulated transient DB failure'));
    const first = await hook(raw);
    spy.mockRestore();
    const retry = await hook(raw); // le prestataire réessaie (comportement standard)

    const pay1 = await db.payment.findUniqueOrThrow({ where: { id: p.id } });
    const order = await db.order.findUniqueOrThrow({ where: { orderNumber } });

    expect(first.status).toBeGreaterThanOrEqual(500);
    expect(retry.status).toBe(200); // « déjà reçu »...
    expect(pay1.status).toBe('pending'); // ... mais jamais traité
    expect(order.status).toBe('awaiting_payment');
  });

  // ---------------------------------------------------------------------
  it('POC-04 — deux remboursements concurrents : le prestataire est appelé deux fois', async () => {
    const orderNumber = await newOrder(readerB);
    const p = await pay(readerB, orderNumber);
    await hook(body({ transactionId: p.tx })).expect(200);
    const order = await db.order.findUniqueOrThrow({ where: { orderNumber } });

    const refundSpy = jest.spyOn(fake, 'refund');
    const [r1, r2] = await Promise.all([
      admin
        .post(`/admin/orders/${order.id}/refund`)
        .set('Origin', ORIGIN)
        .send({ reason: 'poc' }),
      admin
        .post(`/admin/orders/${order.id}/refund`)
        .set('Origin', ORIGIN)
        .send({ reason: 'poc' }),
    ]);
    const calls = refundSpy.mock.calls.length;
    refundSpy.mockRestore();

    // Les deux requêtes ont franchi la garde « statut = paid » avant l'écriture.
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect(calls).toBe(2); // 2 remboursements réels demandés au prestataire
  });

  // ---------------------------------------------------------------------
  it('POC-05 — même lecteur, même livre : plusieurs commandes payées, plusieurs droits d’accès, aucune idempotence de commande', async () => {
    const [o1, o2] = await Promise.all([
      newOrder(readerA),
      newOrder(readerA),
    ]);
    expect(o1).not.toBe(o2); // double clic = 2 commandes
    const p1 = await pay(readerA, o1);
    const p2 = await pay(readerA, o2);
    await hook(body({ transactionId: p1.tx })).expect(200);
    await hook(body({ transactionId: p2.tx })).expect(200);
    const owned = await prisma.readerLibrary.count({
      where: {
        workFormatId: formatId,
        user: { email: `a-${RUN}${DOMAIN}` },
        accessStatus: 'active',
      },
    });
    expect(owned).toBeGreaterThanOrEqual(2); // le même livre acheté et facturé deux fois
  });

  // ---------------------------------------------------------------------
  it('POC-06 — stock physique jamais décrémenté : survente', async () => {
    const f = await admin
      .post(`/admin/works/${workId}/formats`)
      .set('Origin', ORIGIN)
      .send({
        formatType: 'paper',
        price: PRICE,
        deliveryType: 'physical_delivery',
        stockQuantity: 1,
        unlimitedStock: false,
      })
      .expect(201);
    const paperId = (f.body as { id: string }).id;
    const delivery = {
      recipientName: 'X',
      deliveryPhone: '242060000000',
      deliveryCountry: 'CG',
      deliveryCity: 'Brazzaville',
      deliveryAddress: 'rue 1',
    };
    const mk = (agent: Agent): request.Test =>
      agent
        .post('/orders')
        .set('Origin', ORIGIN)
        .send({ items: [{ workFormatId: paperId, quantity: 1 }], ...delivery });
    const [x, y] = await Promise.all([mk(readerA), mk(readerB)]);
    expect([x.status, y.status]).toEqual([201, 201]); // 2 commandes pour 1 exemplaire

    const ox = (x.body as { orderNumber: string }).orderNumber;
    const px = await pay(readerA, ox);
    await hook(body({ transactionId: px.tx })).expect(200);
    const after = await db.workFormat.findUniqueOrThrow({
      where: { id: paperId },
    });
    expect(after.stockQuantity).toBe(1); // inchangé après une vente payée
  });

  // ---------------------------------------------------------------------
  it('POC-07 — remboursement après demande de retrait : le retrait garde le montant et markPaid écrase le statut « cancelled »', async () => {
    const orderNumber = await newOrder(readerB);
    const p = await pay(readerB, orderNumber);
    await hook(body({ transactionId: p.tx })).expect(200);
    const order = await db.order.findUniqueOrThrow({ where: { orderNumber } });
    const item = await db.orderItem.findFirstOrThrow({
      where: { orderId: order.id },
    });

    // L'auteur demande son retrait (revendique les lignes `available`).
    const req = await admin
      .post('/admin/tenant/payouts')
      .set('Origin', ORIGIN)
      .send({
        method: 'mobile_money',
        beneficiaryName: 'Auteur',
        beneficiaryCountry: 'CG',
        beneficiaryAccount: '242060000000',
      });
    expect(req.status).toBe(201);
    const payoutId = (req.body as { id: string }).id;
    const amountBefore = (req.body as { amount: string }).amount;

    // Remboursement du lecteur.
    await admin
      .post(`/admin/orders/${order.id}/refund`)
      .set('Origin', ORIGIN)
      .send({ reason: 'poc' })
      .expect(200);
    const sd1 = await db.saleDistribution.findUniqueOrThrow({
      where: { orderItemId: item.id },
    });
    expect(sd1.payoutStatus).toBe('cancelled');
    expect(sd1.payoutId).toBe(payoutId); // toujours rattachée au retrait

    const payoutMid = await db.payout.findUniqueOrThrow({
      where: { id: payoutId },
    });
    expect(payoutMid.amount.toFixed(2)).toBe(
      Number(amountBefore).toFixed(2),
    ); // montant jamais recalculé

    await admin
      .patch(`/admin/payouts/${payoutId}/approve`)
      .set('Origin', ORIGIN)
      .expect(200);
    await admin
      .patch(`/admin/payouts/${payoutId}/mark-paid`)
      .set('Origin', ORIGIN)
      .send({ providerReference: `ref-${RUN}` })
      .expect(200);
    const sd2 = await db.saleDistribution.findUniqueOrThrow({
      where: { orderItemId: item.id },
    });
    expect(sd2.payoutStatus).toBe('paid'); // ligne remboursée marquée « payée à l'auteur »
  });

  // ---------------------------------------------------------------------
  it('POC-08 — OTP : connexion sans mot de passe (resend + login/otp) et contournement du plafond de 5 essais par rafale concurrente', async () => {
    const email = `otp-${RUN}${DOMAIN}`;
    const agent = request.agent(app.getHttpServer());
    await register(agent, email); // crée l'utilisateur vérifié

    // (a) Aucun mot de passe ni Turnstile requis pour provoquer l'envoi d'un code...
    const anon = request.agent(app.getHttpServer());
    await anon
      .post('/auth/login/otp/resend')
      .set('Origin', ORIGIN)
      .send({ email })
      .expect(204);
    const code = extractLoginOtp(
      [...mail.sent].reverse().find((m) => m.to === email)!.html,
    );
    // ... ni pour le consommer : session obtenue sans jamais fournir le mot de passe.
    await anon
      .post('/auth/login/otp')
      .set('Origin', ORIGIN)
      .send({ email, code })
      .expect(200);
    await anon.get('/auth/me').expect(200);

    // (b) Rafale de 40 essais faux en parallèle : le plafond annoncé est 5.
    const victim = `victim-${RUN}${DOMAIN}`;
    await register(request.agent(app.getHttpServer()), victim);
    await request(app.getHttpServer())
      .post('/auth/login/otp/resend')
      .set('Origin', ORIGIN)
      .send({ email: victim })
      .expect(204);
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        request(app.getHttpServer())
          .post('/auth/login/otp')
          .set('Origin', ORIGIN)
          .send({ email: victim, code: String(100000 + i) }),
      ),
    );
    const processed = results.filter((r) => r.status === 401).length;
    // eslint-disable-next-line no-console
    console.log(`POC-08 essais réellement évalués sur 40 : ${processed} (plafond attendu : 5)`);
    expect(processed).toBeGreaterThan(5);
  });
});

import { createCipheriv, randomBytes } from 'node:crypto';
import * as OTPAuth from 'otpauth';
import request from 'supertest';
import type { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Outils d'enrôlement TOTP pour les suites e2e.
 *
 * Depuis que `RolesGuard` impose le second facteur aux administrateurs, les
 * suites qui créent un compte `admin` doivent l'enrôler, sans quoi toutes
 * leurs routes d'administration répondent 403. L'alternative — désactiver
 * l'obligation en `NODE_ENV=test` — a été écartée : elle ferait disparaître
 * des tests la règle de sécurité la plus importante de ce chantier, et
 * « les tests passent » cesserait de vouloir dire « la règle s'applique ».
 *
 * `enrollTotp()` écrit directement la ligne `user_two_factor`, comme
 * `verifyAndLogin()` écrit directement `emailVerifiedAt` : préparer une
 * fixture n'est pas la même chose que tester le parcours, et le parcours
 * d'enrôlement complet est exercé pour de vrai dans `two-factor.e2e-spec.ts`.
 */

/** Doit correspondre à `TOTP_ENCRYPTION_KEY` dans `test/support/test-env.ts`. */
const TEST_TOTP_KEY = 'c'.repeat(64);

const IV_LENGTH = 12;

/**
 * Reproduit `EncryptionService.encryptWith()` — même format (IV | authTag |
 * texte chiffré, en base64), car la ligne est écrite ici mais relue par le
 * service sous test. Dupliqué plutôt qu'importé pour que le test échoue si le
 * format de stockage change sans que ce helper soit mis à jour, au lieu de
 * suivre silencieusement.
 */
function encryptSecret(secret: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(
    'aes-256-gcm',
    Buffer.from(TEST_TOTP_KEY, 'hex'),
    iv,
  );
  const ciphertext = Buffer.concat([
    cipher.update(secret, 'utf8'),
    cipher.final(),
  ]);

  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
    'base64',
  );
}

/**
 * Oublie le dernier intervalle TOTP accepté par ce compte.
 *
 * À appeler entre deux opérations qui exigent chacune un code, quand elles se
 * suivent dans la même fenêtre de 30 secondes : la seconde réutiliserait le
 * code de la première et serait refusée par l'anti-rejeu — à juste titre.
 * L'alternative serait d'attendre 30 secondes réelles par scénario.
 *
 * Ne masque rien : l'anti-rejeu est vérifié sans cette remise à zéro par les
 * scénarios « refuse la réutilisation d'un code TOTP déjà accepté » et
 * « refuse un code d'un intervalle antérieur ».
 */
export async function resetTotpCounter(
  prisma: PrismaService,
  email: string,
): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    select: { id: true },
  });
  await prisma.userTwoFactor.updateMany({
    where: { userId: user.id },
    data: { lastAcceptedCounter: null },
  });
}

/** Code valide à l'instant présent, pour ce secret. */
export function totpCodeFor(secret: string): string {
  return new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  }).generate();
}

/**
 * Active le second facteur d'un compte, par son identifiant, et renvoie son
 * secret base32 pour que l'appelant puisse produire des codes valides.
 *
 * Variante par identifiant : les suites d'administration ont déjà l'objet
 * utilisateur sous la main au moment où elles lui attribuent le rôle `admin`,
 * et c'est précisément là qu'il faut enrôler. Aucune reconnexion n'est
 * nécessaire ensuite — `SessionService.resolve()` relit les rôles et l'état du
 * second facteur à chaque requête, donc une session ouverte avant l'enrôlement
 * devient bonne pour l'administration dès l'écriture de cette ligne.
 */
export async function enrollTotpForUser(
  prisma: PrismaService,
  userId: string,
): Promise<string> {
  const secret = new OTPAuth.Secret({ size: 20 }).base32;

  await prisma.userTwoFactor.upsert({
    where: { userId },
    create: {
      userId,
      secretEncrypted: encryptSecret(secret),
      enabled: true,
      confirmedAt: new Date(),
    },
    update: {
      secretEncrypted: encryptSecret(secret),
      enabled: true,
      confirmedAt: new Date(),
      lastAcceptedCounter: null,
    },
  });

  return secret;
}

/** Même chose, par adresse e-mail. */
export async function enrollTotp(
  prisma: PrismaService,
  email: string,
): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    select: { id: true },
  });

  return enrollTotpForUser(prisma, user.id);
}

/**
 * Connecte un compte protégé par TOTP : mot de passe, puis code, puis session.
 * Pendant de `verifyAndLogin()` pour les comptes sans second facteur.
 *
 * Le cookie de l'étape intermédiaire est porté par l'agent supertest, comme il
 * le serait par un navigateur — il n'est jamais lu ni transmis à la main, ce
 * qui vérifie au passage que la route s'appuie bien sur lui et non sur un
 * identifiant fourni dans le corps de la requête.
 *
 * Remet `lastAcceptedCounter` à zéro avant de se connecter. Ce n'est pas un
 * contournement de l'anti-rejeu mais sa conséquence directe : deux connexions
 * successives dans le même intervalle de 30 secondes emploieraient le même
 * code, et la seconde serait refusée — à juste titre. Un test qui a besoin de
 * deux sessions devrait sinon attendre 30 secondes réelles. L'anti-rejeu est
 * vérifié pour de vrai, et sans cette remise à zéro, par le scénario
 * « refuse la réutilisation d'un code TOTP déjà accepté ».
 */
export async function loginWithTotp(
  agent: ReturnType<typeof request.agent>,
  prisma: PrismaService,
  origin: string,
  email: string,
  secret: string,
  password = 'MotDePasse1',
): Promise<void> {
  const user = await prisma.user.update({
    where: { email },
    data: { emailVerifiedAt: new Date() },
    select: { id: true },
  });
  await prisma.userTwoFactor.updateMany({
    where: { userId: user.id },
    data: { lastAcceptedCounter: null },
  });

  const login = await agent
    .post('/auth/login')
    .set('Origin', origin)
    .send({ email, password })
    .expect(200);

  const status = (login.body as { status?: string }).status;
  if (status !== 'totp_required') {
    throw new Error(
      `Connexion de ${email} : « totp_required » attendu, reçu « ${status} ».`,
    );
  }

  await agent
    .post('/auth/login/totp')
    .set('Origin', origin)
    .send({ code: totpCodeFor(secret) })
    .expect(200);
}

/**
 * Raccourci des suites d'administration : enrôle le compte puis le connecte.
 * Renvoie le secret, utile si le test doit produire d'autres codes ensuite.
 */
export async function enrollAndLoginAdmin(
  agent: ReturnType<typeof request.agent>,
  prisma: PrismaService,
  origin: string,
  email: string,
  password = 'MotDePasse1',
): Promise<string> {
  const secret = await enrollTotp(prisma, email);
  await loginWithTotp(agent, prisma, origin, email, secret, password);
  return secret;
}

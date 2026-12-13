import { createHash } from 'node:crypto';
import type { PrismaService } from '../../prisma/prisma.service';
import { PendingLoginService } from './pending-login.service';

const USER_ID = 'user-1';

interface Row {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

function fakePrisma(rows: Row[]) {
  let sequence = 0;
  return {
    pendingLogin: {
      create: ({ data }: { data: Omit<Row, 'id'> }) => {
        const row = { id: `pending-${(sequence += 1)}`, ...data };
        rows.push(row);
        return Promise.resolve(row);
      },
      findUnique: ({ where }: { where: { tokenHash: string } }) =>
        Promise.resolve(
          rows.find((row) => row.tokenHash === where.tokenHash) ?? null,
        ),
      delete: ({ where }: { where: { id: string } }) => {
        const index = rows.findIndex((row) => row.id === where.id);
        if (index >= 0) {
          rows.splice(index, 1);
        }
        return Promise.resolve({});
      },
      deleteMany: ({
        where,
      }: {
        where: { userId?: string; tokenHash?: string };
      }) => {
        const kept = rows.filter((row) =>
          where.tokenHash
            ? row.tokenHash !== where.tokenHash
            : row.userId !== where.userId,
        );
        const removed = rows.length - kept.length;
        rows.splice(0, rows.length, ...kept);
        return Promise.resolve({ count: removed });
      },
    },
    $transaction: (operations: Promise<unknown>[]) => Promise.all(operations),
  } as unknown as PrismaService;
}

const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

describe('PendingLoginService', () => {
  it('émet un jeton opaque à haute entropie et n’en stocke que l’empreinte', async () => {
    const rows: Row[] = [];
    const service = new PendingLoginService(fakePrisma(rows));

    const { token, expiresAt } = await service.create(USER_ID);

    // 32 octets en base64url.
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(rows).toHaveLength(1);
    // Le jeton lui-même n'est nulle part en base.
    expect(rows[0].tokenHash).not.toBe(token);
    expect(rows[0].tokenHash).toBe(sha256(token));
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('expire en cinq minutes, bien avant un code e-mail', async () => {
    const rows: Row[] = [];
    const service = new PendingLoginService(fakePrisma(rows));

    const { expiresAt } = await service.create(USER_ID);

    const minutes = (expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(4.9);
    expect(minutes).toBeLessThanOrEqual(5);
  });

  it('résout un jeton valide sans le consommer', async () => {
    const rows: Row[] = [];
    const service = new PendingLoginService(fakePrisma(rows));
    const { token } = await service.create(USER_ID);

    expect(await service.resolve(token)).toBe(USER_ID);
    // Toujours résoluble : une saisie de code ratée ne doit pas obliger à
    // ressaisir le mot de passe.
    expect(await service.resolve(token)).toBe(USER_ID);
    expect(rows).toHaveLength(1);
  });

  it('refuse un jeton inconnu', async () => {
    const service = new PendingLoginService(fakePrisma([]));

    expect(await service.resolve('jeton-inexistant')).toBeNull();
  });

  it('refuse un jeton expiré et le purge au passage', async () => {
    const rows: Row[] = [];
    const service = new PendingLoginService(fakePrisma(rows));
    const { token } = await service.create(USER_ID);
    // On force l'expiration plutôt que d'attendre cinq minutes.
    rows[0].expiresAt = new Date(Date.now() - 1_000);

    expect(await service.resolve(token)).toBeNull();
    expect(rows).toHaveLength(0);
  });

  it('rend un jeton inutilisable après consommation (usage unique)', async () => {
    const rows: Row[] = [];
    const service = new PendingLoginService(fakePrisma(rows));
    const { token } = await service.create(USER_ID);

    await service.consume(token);

    expect(await service.resolve(token)).toBeNull();
    expect(rows).toHaveLength(0);
  });

  it('invalide la tentative précédente à chaque nouvelle saisie de mot de passe', async () => {
    const rows: Row[] = [];
    const service = new PendingLoginService(fakePrisma(rows));

    const premier = await service.create(USER_ID);
    const second = await service.create(USER_ID);

    expect(rows).toHaveLength(1);
    expect(await service.resolve(premier.token)).toBeNull();
    expect(await service.resolve(second.token)).toBe(USER_ID);
  });

  it('supprime toutes les étapes d’un compte après un changement de sécurité', async () => {
    const rows: Row[] = [];
    const service = new PendingLoginService(fakePrisma(rows));
    const { token } = await service.create(USER_ID);

    await service.destroyAllForUser(USER_ID);

    expect(await service.resolve(token)).toBeNull();
    expect(rows).toHaveLength(0);
  });
});

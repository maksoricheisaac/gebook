import type { PrismaService } from '../../prisma/prisma.service';
import { RecoveryCodeService, __testing } from './recovery-code.service';

const USER_ID = 'user-1';

interface Row {
  userId: string;
  codeHash: string;
  usedAt: Date | null;
}

/**
 * Faux Prisma qui reproduit la sémantique dont dépend le service : en
 * particulier, `updateMany` ne touche que les lignes correspondant à la
 * clause `where`, `usedAt: null` comprise — c'est précisément cette condition
 * qui garantit l'usage unique, et un faux qui l'ignorerait rendrait le test
 * aveugle au bug qu'il doit attraper.
 */
function fakePrisma(rows: Row[]) {
  return {
    twoFactorRecoveryCode: {
      deleteMany: ({ where }: { where: { userId: string } }) => {
        const removed = rows.filter(
          (row) => row.userId === where.userId,
        ).length;
        rows.splice(
          0,
          rows.length,
          ...rows.filter((r) => r.userId !== where.userId),
        );
        return Promise.resolve({ count: removed });
      },
      createMany: ({
        data,
      }: {
        data: { userId: string; codeHash: string }[];
      }) => {
        rows.push(...data.map((item) => ({ ...item, usedAt: null })));
        return Promise.resolve({ count: data.length });
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { userId: string; codeHash: string; usedAt: null };
        data: { usedAt: Date };
      }) => {
        const match = rows.find(
          (row) =>
            row.userId === where.userId &&
            row.codeHash === where.codeHash &&
            row.usedAt === null,
        );
        if (!match) {
          return Promise.resolve({ count: 0 });
        }
        match.usedAt = data.usedAt;
        return Promise.resolve({ count: 1 });
      },
      count: ({ where }: { where: { userId: string; usedAt?: unknown } }) => {
        const scoped = rows.filter((row) => row.userId === where.userId);
        if (where.usedAt) {
          return Promise.resolve(
            scoped.filter((row) => row.usedAt !== null).length,
          );
        }
        return Promise.resolve(scoped.length);
      },
    },
    $transaction: (operations: Promise<unknown>[]) => Promise.all(operations),
  } as unknown as PrismaService;
}

describe('RecoveryCodeService', () => {
  it('génère dix codes distincts, lisibles et sans caractères ambigus', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));

    const codes = await service.replaceAll(USER_ID);

    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) {
      // Format `XXXXX-XXXXX`, alphabet sans 0/1/O/I/L.
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
    }
  });

  it('ne stocke que des empreintes, jamais les codes', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));

    const codes = await service.replaceAll(USER_ID);

    expect(rows).toHaveLength(10);
    for (const row of rows) {
      expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/);
      // Aucun code en clair ne se retrouve dans la ligne stockée.
      expect(codes).not.toContain(row.codeHash);
    }
    // Et l'empreinte stockée correspond bien au code remis.
    expect(rows.map((row) => row.codeHash).sort()).toEqual(
      codes
        .map((code) => __testing.hashCode(__testing.normalizeCode(code)))
        .sort(),
    );
  });

  it('accepte un code valide une fois', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));
    const [code] = await service.replaceAll(USER_ID);

    expect(await service.consume(USER_ID, code)).toBe(true);
  });

  it('refuse la réutilisation d’un code déjà consommé', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));
    const [code] = await service.replaceAll(USER_ID);

    expect(await service.consume(USER_ID, code)).toBe(true);
    expect(await service.consume(USER_ID, code)).toBe(false);
  });

  it('tolère tiret, espaces et minuscules à la saisie', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));
    const codes = await service.replaceAll(USER_ID);

    expect(await service.consume(USER_ID, codes[0].toLowerCase())).toBe(true);
    expect(await service.consume(USER_ID, codes[1].replace('-', ''))).toBe(
      true,
    );
    expect(await service.consume(USER_ID, ` ${codes[2]} `)).toBe(true);
  });

  it('refuse un code inconnu et une saisie vide', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));
    await service.replaceAll(USER_ID);

    expect(await service.consume(USER_ID, 'ZZZZZ-ZZZZZ')).toBe(false);
    expect(await service.consume(USER_ID, '')).toBe(false);
    expect(await service.consume(USER_ID, '   ')).toBe(false);
  });

  it('refuse le code d’un autre compte', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));
    const [code] = await service.replaceAll(USER_ID);

    expect(await service.consume('autre-compte', code)).toBe(false);
    // Et le code reste utilisable par son propriétaire.
    expect(await service.consume(USER_ID, code)).toBe(true);
  });

  it('invalide les anciens codes à la régénération', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));
    const anciens = await service.replaceAll(USER_ID);

    const nouveaux = await service.replaceAll(USER_ID);

    expect(rows).toHaveLength(10);
    for (const ancien of anciens) {
      expect(await service.consume(USER_ID, ancien)).toBe(false);
    }
    expect(await service.consume(USER_ID, nouveaux[0])).toBe(true);
  });

  it('décompte les codes restants sans jamais les révéler', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));
    const codes = await service.replaceAll(USER_ID);

    expect(await service.status(USER_ID)).toEqual({ total: 10, remaining: 10 });

    await service.consume(USER_ID, codes[0]);
    await service.consume(USER_ID, codes[1]);

    expect(await service.status(USER_ID)).toEqual({ total: 10, remaining: 8 });
  });

  it('supprime tous les codes d’un compte', async () => {
    const rows: Row[] = [];
    const service = new RecoveryCodeService(fakePrisma(rows));
    await service.replaceAll(USER_ID);

    await service.destroyAllForUser(USER_ID);

    expect(rows).toHaveLength(0);
    expect(await service.status(USER_ID)).toEqual({ total: 0, remaining: 0 });
  });
});

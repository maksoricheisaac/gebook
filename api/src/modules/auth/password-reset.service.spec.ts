import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../prisma/prisma.service';
import type { MailService } from '@modules/mail/mail.service';
import { PasswordResetService } from './password-reset.service';

/**
 * Tests unitaires : ce qui est vérifié ici relève du code applicatif, pas d'une
 * contrainte que PostgreSQL ferait respecter — à savoir que le jeton parti par
 * e-mail n'est jamais stocké, et qu'un lien ne sert qu'une fois.
 */

interface StoredToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

/** Fausse table `password_reset_tokens`, en mémoire. */
function fakePrisma(rows: StoredToken[] = []) {
  const created: StoredToken[] = [...rows];

  const prisma = {
    passwordResetToken: {
      deleteMany: jest.fn(({ where }: { where: Record<string, string> }) => {
        const before = created.length;
        for (let index = created.length - 1; index >= 0; index -= 1) {
          const row = created[index];
          if (
            (where.id !== undefined && row.id === where.id) ||
            (where.userId !== undefined && row.userId === where.userId)
          ) {
            created.splice(index, 1);
          }
        }
        return Promise.resolve({ count: before - created.length });
      }),
      create: jest.fn(({ data }: { data: Omit<StoredToken, 'id'> }) => {
        created.push({ id: `tok-${created.length + 1}`, ...data });
        return Promise.resolve(created.at(-1));
      }),
      findUnique: jest.fn(({ where }: { where: { tokenHash: string } }) =>
        Promise.resolve(
          created.find((row) => row.tokenHash === where.tokenHash) ?? null,
        ),
      ),
    },
    // Les opérations de `send()` partent en transaction : les rejouer en série
    // suffit ici, l'atomicité étant une garantie de Prisma et non de ce code.
    $transaction: jest.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  } as unknown as PrismaService;

  return { prisma, rows: created };
}

const config = {
  get: jest.fn((key: string) =>
    key === 'APP_PUBLIC_URL' ? 'https://gebook.test' : undefined,
  ),
} as unknown as ConfigService;

const RECIPIENT = {
  id: 'user-1',
  email: 'jeanne@example.test',
  firstName: 'Jeanne',
};

function service(prisma: PrismaService, send = jest.fn()) {
  const mail = { send } as unknown as MailService;
  const instance = new PasswordResetService(prisma, mail, config);
  // Le service journalise par `Logger` : on le neutralise pour ne pas polluer
  // la sortie des tests.
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  return instance;
}

describe('PasswordResetService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('send', () => {
    it('ne stocke jamais le jeton, seulement son empreinte', async () => {
      const { prisma, rows } = fakePrisma();
      const send = jest.fn();

      await service(prisma, send).send(RECIPIENT);

      const [{ html }] = send.mock.calls[0] as [{ html: string }];
      const token = /token=([A-Za-z0-9_-]+)/.exec(html)?.[1];
      expect(token).toBeDefined();

      expect(rows).toHaveLength(1);
      expect(rows[0].tokenHash).toBe(
        createHash('sha256').update(token!).digest('hex'),
      );
      // La forme la plus directe de la garantie : le jeton lui-même n'apparaît
      // nulle part dans ce qui est écrit.
      expect(rows[0].tokenHash).not.toBe(token);
    });

    it('invalide le lien précédent du même compte', async () => {
      const { prisma, rows } = fakePrisma([
        {
          id: 'ancien',
          userId: RECIPIENT.id,
          tokenHash: 'empreinte-precedente',
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      ]);

      await service(prisma).send(RECIPIENT);

      expect(rows).toHaveLength(1);
      expect(rows[0].id).not.toBe('ancien');
    });

    /** Le lien vaut le compte : une heure, pas vingt-quatre. */
    it('fixe une expiration d’une heure', async () => {
      const { prisma, rows } = fakePrisma();

      await service(prisma).send(RECIPIENT);

      const minutes = Math.round(
        (rows[0].expiresAt.getTime() - Date.now()) / 60_000,
      );
      expect(minutes).toBe(60);
    });

    it('envoie un lien vers la page de réinitialisation du frontend', async () => {
      const { prisma } = fakePrisma();
      const send = jest.fn();

      await service(prisma, send).send(RECIPIENT);

      const [message] = send.mock.calls[0] as [{ to: string; html: string }];
      expect(message.to).toBe(RECIPIENT.email);
      expect(message.html).toContain(
        'https://gebook.test/mot-de-passe/reinitialiser?token=',
      );
    });
  });

  describe('consume', () => {
    it('accepte un jeton valide une seule fois', async () => {
      const { prisma } = fakePrisma();
      const send = jest.fn();
      const instance = service(prisma, send);

      await instance.send(RECIPIENT);
      const [{ html }] = send.mock.calls[0] as [{ html: string }];
      const token = /token=([A-Za-z0-9_-]+)/.exec(html)![1];

      await expect(instance.consume(token)).resolves.toEqual({
        userId: RECIPIENT.id,
      });
      // Usage unique : un lien intercepté après coup ne vaut plus rien.
      await expect(instance.consume(token)).resolves.toBeNull();
    });

    it('refuse un jeton expiré', async () => {
      const token = 'jeton-perime';
      const { prisma } = fakePrisma([
        {
          id: 'tok-expire',
          userId: RECIPIENT.id,
          tokenHash: createHash('sha256').update(token).digest('hex'),
          expiresAt: new Date(Date.now() - 1000),
        },
      ]);

      await expect(service(prisma).consume(token)).resolves.toBeNull();
    });

    it('refuse un jeton inconnu', async () => {
      const { prisma } = fakePrisma();

      await expect(service(prisma).consume('invente')).resolves.toBeNull();
    });
  });
});

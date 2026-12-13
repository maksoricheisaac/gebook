import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Très court, et plus court encore que le code e-mail (10 minutes) : cette
 * étape ne demande pas d'aller consulter sa boîte mail, seulement d'ouvrir une
 * application déjà installée. Cinq minutes couvrent largement le geste, et
 * réduisent d'autant la durée pendant laquelle un jeton intercepté reste
 * exploitable.
 */
const PENDING_LOGIN_TTL_MINUTES = 5;

export interface CreatedPendingLogin {
  token: string;
  expiresAt: Date;
}

/**
 * Étape intermédiaire d'une connexion en attente du code TOTP.
 *
 * Le mot de passe a été vérifié, mais **aucune session authentifiée n'existe
 * encore** : le jeton émis ici ne donne accès à rien d'autre qu'à la route de
 * vérification du second facteur. Il ne porte aucun rôle, ne résout aucun
 * utilisateur dans `AuthGuard`, et n'est accepté que par
 * `AuthService.verifyTotp()` et `verifyRecoveryCode()`.
 *
 * Même construction que `SessionService` : jeton opaque de 32 octets, seul son
 * hachage SHA-256 en base. Une lecture du dump ne permet pas de reconstituer
 * un jeton valide, et le jeton n'est jamais réutilisable (`consume()` supprime
 * la ligne avant que la session ne soit créée).
 */
@Injectable()
export class PendingLoginService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ouvre l'étape intermédiaire pour ce compte. Les étapes précédentes du même
   * compte sont supprimées : une nouvelle saisie de mot de passe invalide la
   * tentative abandonnée, plutôt que de laisser s'accumuler des jetons encore
   * valides dont l'utilisateur ne sait plus rien.
   */
  async create(userId: string): Promise<CreatedPendingLogin> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(
      Date.now() + PENDING_LOGIN_TTL_MINUTES * 60 * 1000,
    );

    await this.prisma.$transaction([
      this.prisma.pendingLogin.deleteMany({ where: { userId } }),
      this.prisma.pendingLogin.create({
        data: { userId, tokenHash: hashToken(token), expiresAt },
      }),
    ]);

    return { token, expiresAt };
  }

  /**
   * Résout un jeton en identifiant de compte **sans le consommer** : la
   * vérification du code TOTP peut échouer (code faux, code rejoué), et une
   * tentative ratée ne doit pas forcer à ressaisir le mot de passe. La
   * consommation n'a lieu qu'au succès, via `consume()`.
   *
   * Une étape expirée est purgée au passage plutôt que laissée en base —
   * exactement comme `SessionService.resolve()` traite une session expirée.
   */
  async resolve(token: string): Promise<string | null> {
    const pending = await this.prisma.pendingLogin.findUnique({
      where: { tokenHash: hashToken(token) },
    });

    if (!pending) {
      return null;
    }

    if (pending.expiresAt <= new Date()) {
      await this.prisma.pendingLogin
        .delete({ where: { id: pending.id } })
        .catch(() => undefined);
      return null;
    }

    return pending.userId;
  }

  /** Usage unique : appelé juste avant la création de la session. */
  async consume(token: string): Promise<void> {
    await this.prisma.pendingLogin.deleteMany({
      where: { tokenHash: hashToken(token) },
    });
  }

  /**
   * Supprime toutes les étapes en attente d'un compte. Appelé à chaque
   * changement de paramètre de sécurité (activation, désactivation,
   * régénération, réinitialisation administrative) : une tentative de
   * connexion ouverte sous l'ancienne configuration ne doit jamais aboutir
   * sous la nouvelle.
   */
  async destroyAllForUser(userId: string): Promise<void> {
    await this.prisma.pendingLogin.deleteMany({ where: { userId } });
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

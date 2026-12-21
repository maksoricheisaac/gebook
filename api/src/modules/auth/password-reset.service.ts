import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { escapeHtml, renderEmailLayout } from '@modules/mail/email-layout';
import { MailService, MailUnavailableError } from '@modules/mail/mail.service';

/**
 * Durée de validité du lien de réinitialisation.
 *
 * Une heure, contre 24 pour le lien de vérification d'adresse : celui-ci
 * **remplace le mot de passe**, il vaut donc le compte entier tant qu'il est
 * valide. Une boîte mail consultée le lendemain justifie d'attendre pour
 * confirmer une inscription ; elle ne justifie pas de laisser une prise de
 * contrôle ouverte aussi longtemps. Qui dépasse l'heure redemande un lien.
 */
const RESET_TOKEN_TTL_MINUTES = 60;

export interface PasswordResetRecipient {
  id: string;
  email: string;
  firstName: string;
}

/**
 * Réinitialisation de mot de passe, sur le même principe que
 * `EmailVerificationService` : seul le hachage SHA-256 du jeton est stocké,
 * jamais le jeton envoyé par e-mail — une fuite de la base ne suffit donc pas
 * à reprendre un compte.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Génère un jeton et envoie le lien. Les jetons précédents du compte sont
   * supprimés au passage : un seul lien valide à la fois, celui du dernier
   * e-mail reçu. Demander un nouveau lien invalide donc le précédent, ce qui
   * est exactement ce qu'on attend si le premier a fuité.
   */
  async send(user: PasswordResetRecipient): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(
      Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000,
    );

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
      }),
    ]);

    const frontendUrl = this.frontendUrl();
    const resetUrl = `${frontendUrl}/mot-de-passe/reinitialiser?token=${token}`;
    const firstName = escapeHtml(user.firstName);

    const html = renderEmailLayout({
      previewText:
        'Choisissez un nouveau mot de passe pour votre compte GeBook.',
      heading: 'Réinitialisez votre mot de passe',
      paragraphs: [
        `Bonjour ${firstName},`,
        'Vous avez demandé à choisir un nouveau mot de passe pour votre compte GeBook. Ce lien vous y conduit directement.',
        'Votre mot de passe actuel reste valable tant que vous n’en avez pas choisi un nouveau.',
      ],
      ctaLabel: 'Choisir un nouveau mot de passe',
      ctaUrl: resetUrl,
      footnote: `Ce lien est valable ${RESET_TOKEN_TTL_MINUTES} minutes et ne sert qu’une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.`,
      logoUrl: `${frontendUrl}/logo_gebook.png`,
    });

    try {
      await this.mail.send({
        to: user.email,
        subject: 'Réinitialisez votre mot de passe — GeBook',
        html,
      });
    } catch (error) {
      if (error instanceof MailUnavailableError) {
        this.logger.error(
          error.message,
          error.cause instanceof Error ? error.cause.stack : undefined,
        );
      }
      throw error;
    }
  }

  /**
   * Consomme un jeton : renvoie l'identifiant du compte et supprime tous les
   * jetons de ce compte (usage unique), ou `null` si le jeton est inconnu ou
   * expiré.
   *
   * La suppression a lieu **avant** le changement de mot de passe, dans la
   * transaction de l'appelant : deux requêtes concurrentes sur le même lien ne
   * doivent pas aboutir toutes les deux.
   */
  async consume(token: string): Promise<{ userId: string } | null> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });

    if (!record || record.expiresAt <= new Date()) {
      return null;
    }

    const { count } = await this.prisma.passwordResetToken.deleteMany({
      where: { id: record.id },
    });

    // Un autre appel a consommé ce jeton entre-temps : ne pas le traiter deux
    // fois. `deleteMany` sert de verrou — la ligne ne disparaît qu'une fois.
    if (count === 0) {
      return null;
    }

    await this.prisma.passwordResetToken.deleteMany({
      where: { userId: record.userId },
    });

    return { userId: record.userId };
  }

  private frontendUrl(): string {
    const configured = this.config.get<string>('APP_PUBLIC_URL');
    if (configured) {
      return configured.replace(/\/$/, '');
    }
    const corsOrigins = this.config.get<string[]>('CORS_ORIGINS') ?? [];
    return (corsOrigins[0] ?? 'http://localhost:3000').replace(/\/$/, '');
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

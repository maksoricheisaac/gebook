import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

/** `email_verify` : renvois du lien de vérification d'adresse (brief §1) —
 * même mécanisme, pour éviter qu'un compte non vérifié ne serve à bombarder
 * une boîte mail de renvois. `otp` : renvois du code de connexion (brief §2).
 * `otp_verify` : tentatives de saisie de ce code — un code à 6 chiffres n'a
 * que 10^6 valeurs possibles, une tentative sans limite le rendrait devinable
 * par force brute avant même son expiration. `register` : inscriptions par IP
 * (audit pré-production — anti-abus/DoS sur la création de comptes).
 * `tenant_create` : créations d'espace par utilisateur (idem, anti-abus sur
 * `POST /tenants`). `totp_verify` : saisies d'un code TOTP — même raison que
 * `otp_verify`, six chiffres ne résistent pas à une force brute illimitée,
 * avec en plus le fait qu'un code TOTP reste valide 90 secondes au lieu de
 * 10 minutes. `recovery_verify` : saisies d'un code de récupération — son
 * entropie (80 bits) le met hors de portée d'une force brute, mais la limite
 * évite qu'une route de connexion ne serve de banc d'essai gratuit.
 * `password_reset` et `password_reset_ip` : demandes de lien de
 * réinitialisation, par adresse et par IP — sans la première, une adresse
 * recevrait autant d'e-mails que l'attaquant en demande ; sans la seconde, il
 * suffirait de changer d'adresse cible à chaque requête pour parcourir une
 * liste entière. Le compteur par IP sert aussi aux tentatives de jeton, pour
 * que la route ne devienne pas un banc d'essai gratuit.
 * `totp_ip` : saisies d'un second facteur par IP, en plus du compteur par
 * compte — même double compteur que la connexion par mot de passe, sans quoi
 * un attaquant essaierait un code sur mille comptes différents plutôt que
 * mille codes sur un seul. */
export type ThrottleScope =
  | 'email'
  | 'ip'
  | 'setup'
  | 'email_verify'
  | 'otp'
  | 'otp_verify'
  | 'register'
  | 'tenant_create'
  | 'totp_verify'
  | 'totp_ip'
  | 'recovery_verify'
  | 'password_reset'
  | 'password_reset_ip';

/**
 * Limitation des tentatives de connexion, à double compteur (audit §32, corrige S-05).
 *
 * La version PHP ne limitait que par `sha256(email|ip)` : changer d'IP suffisait à
 * repartir de zéro sur le même compte. Ici, le compte et l'IP ont chacun leur propre
 * compteur, et le blocage s'applique si l'un des deux dépasse le seuil.
 */
@Injectable()
export class LoginThrottleService {
  constructor(private readonly prisma: PrismaService) {}

  async isBlocked(scope: ThrottleScope, identifier: string): Promise<boolean> {
    const record = await this.prisma.loginAttempt.findUnique({
      where: { key: this.key(scope, identifier) },
    });

    if (!record || record.expiresAt <= new Date()) {
      return false;
    }

    return record.count >= MAX_ATTEMPTS;
  }

  async hit(scope: ThrottleScope, identifier: string): Promise<void> {
    const key = this.key(scope, identifier);
    const now = new Date();
    const existing = await this.prisma.loginAttempt.findUnique({
      where: { key },
    });

    if (existing && existing.expiresAt > now) {
      // Incrément atomique côté base : corrige la lecture-modification-écriture non
      // protégée de la version PHP.
      await this.prisma.loginAttempt.update({
        where: { key },
        data: { count: { increment: 1 } },
      });
      return;
    }

    await this.prisma.loginAttempt.upsert({
      where: { key },
      update: { count: 1, expiresAt: new Date(now.getTime() + WINDOW_MS) },
      create: { key, count: 1, expiresAt: new Date(now.getTime() + WINDOW_MS) },
    });
  }

  async clear(scope: ThrottleScope, identifier: string): Promise<void> {
    await this.prisma.loginAttempt
      .delete({ where: { key: this.key(scope, identifier) } })
      .catch(() => undefined);
  }

  private key(scope: ThrottleScope, identifier: string): string {
    return createHash('sha256')
      .update(`${scope}:${identifier.toLowerCase()}`)
      .digest('hex');
  }
}

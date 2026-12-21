import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { EncryptionService, TOTP_KEY } from '@common/crypto/encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginThrottleService } from './login-throttle.service';
import { PendingLoginService } from './pending-login.service';
import { RecoveryCodeService } from './recovery-code.service';
import { SessionService } from './session.service';
import { TotpService } from './totp.service';

/** Rôle plateforme pour lequel le second facteur n'est pas négociable (brief §2.4). */
const ADMIN_ROLE = 'admin';

export interface TwoFactorStatus {
  enabled: boolean;
  confirmedAt: Date | null;
  /**
   * Le rôle du compte rend-il le TOTP obligatoire ? Indépendant de l'état
   * d'activation : reste vrai pour un administrateur déjà protégé, ce qui est
   * précisément ce dont l'interface a besoin pour ne pas lui proposer une
   * désactivation que `disable()` refusera.
   */
  mandatory: boolean;
  /**
   * L'obligation est-elle encore à satisfaire ? Autrement dit `mandatory` et
   * protection inactive — l'état qui bloque l'accès à l'administration.
   */
  required: boolean;
  recoveryCodes: { total: number; remaining: number };
}

export interface TwoFactorEnrollment {
  /** Image PNG du QR Code, en data URI — à afficher tel quel. */
  qrCodeDataUrl: string;
  /**
   * Secret en base32, pour la saisie manuelle dans les applications qui ne
   * lisent pas de QR Code. Exposé **uniquement** par cette route, et seulement
   * tant que l'enrôlement n'est pas confirmé.
   */
  manualEntryKey: string;
}

/**
 * Cycle de vie du second facteur TOTP d'un compte : enrôlement, confirmation,
 * désactivation, régénération des codes de récupération.
 *
 * La mécanique RFC 6238 elle-même vit dans `TotpService`, les codes de
 * récupération dans `RecoveryCodeService`, l'étape intermédiaire de connexion
 * dans `PendingLoginService`. Ce service orchestre les trois et porte les
 * règles qui relèvent du compte : qui doit activer, ce qu'il faut prouver pour
 * désactiver, et ce qu'un changement de sécurité invalide.
 *
 * Deux invariants tiennent tout le reste :
 *
 *  1. le secret ne quitte jamais la base en clair (chiffré AES-256-GCM avec
 *     `TOTP_ENCRYPTION_KEY`, déchiffré en mémoire le temps d'une vérification,
 *     jamais journalisé, jamais présent dans un DTO de réponse après
 *     confirmation) ;
 *  2. `enabled` ne passe à `true` qu'après vérification réussie d'un premier
 *     code — jamais à la création du secret (exigence explicite du brief).
 */
@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly totp: TotpService,
    private readonly recoveryCodes: RecoveryCodeService,
    private readonly pendingLogins: PendingLoginService,
    private readonly sessions: SessionService,
    private readonly throttle: LoginThrottleService,
    private readonly encryption: EncryptionService,
  ) {}

  /** Le TOTP est-il actif et confirmé pour ce compte ? */
  async isEnabled(userId: string): Promise<boolean> {
    const record = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
      select: { enabled: true, confirmedAt: true },
    });

    return record?.enabled === true && record.confirmedAt !== null;
  }

  /**
   * Le compte est-il tenu d'activer le TOTP ? Vrai pour le rôle plateforme
   * `admin` uniquement : auteur et lecteur restent libres (brief §2.4).
   */
  static isRequiredFor(roles: string[]): boolean {
    return roles.includes(ADMIN_ROLE);
  }

  async status(userId: string, roles: string[]): Promise<TwoFactorStatus> {
    const [record, recoveryCodes] = await Promise.all([
      this.prisma.userTwoFactor.findUnique({
        where: { userId },
        select: { enabled: true, confirmedAt: true },
      }),
      this.recoveryCodes.status(userId),
    ]);

    const enabled = record?.enabled === true && record.confirmedAt !== null;

    const mandatory = TwoFactorService.isRequiredFor(roles);

    return {
      enabled,
      confirmedAt: record?.confirmedAt ?? null,
      mandatory,
      required: mandatory && !enabled,
      recoveryCodes,
    };
  }

  /**
   * Démarre l'enrôlement : génère un secret, le stocke chiffré et **non
   * activé**, et renvoie de quoi le transférer au téléphone.
   *
   * Appeler cette route alors qu'un enrôlement est déjà en cours écrase le
   * secret précédent : l'utilisateur qui a fermé la modale sans aller au bout,
   * ou qui a changé de téléphone en cours de route, repart d'un QR Code propre
   * plutôt que de rester coincé sur un secret qu'il n'a plus. Un enrôlement
   * déjà **confirmé**, lui, est protégé — il faut d'abord désactiver.
   */
  async startEnrollment(
    userId: string,
    email: string,
  ): Promise<TwoFactorEnrollment> {
    if (await this.isEnabled(userId)) {
      throw new BadRequestException(
        'La double authentification est déjà active sur ce compte.',
      );
    }

    const { secret, uri } = this.totp.generate(email);

    await this.prisma.userTwoFactor.upsert({
      where: { userId },
      create: {
        userId,
        secretEncrypted: this.encryption.encryptWith(TOTP_KEY, secret),
      },
      update: {
        secretEncrypted: this.encryption.encryptWith(TOTP_KEY, secret),
        enabled: false,
        confirmedAt: null,
        lastAcceptedCounter: null,
      },
    });

    return {
      qrCodeDataUrl: await this.totp.qrCodeDataUrl(uri),
      manualEntryKey: secret,
    };
  }

  /**
   * Confirme l'enrôlement par la saisie d'un premier code, active le second
   * facteur et remet les dix codes de récupération.
   *
   * C'est le seul point qui fait passer `enabled` à `true`. Les codes de
   * récupération ne sont renvoyés qu'ici, une seule fois.
   */
  async confirmEnrollment(
    userId: string,
    email: string,
    code: string,
  ): Promise<string[]> {
    await this.guardAttempts('totp_verify', userId);

    const record = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
    });

    if (!record || record.enabled) {
      throw new BadRequestException(
        "Aucune configuration de double authentification n'est en attente sur ce compte.",
      );
    }

    const counter = this.totp.verify(
      this.encryption.decryptWith(TOTP_KEY, record.secretEncrypted),
      email,
      code,
    );

    if (counter === null) {
      await this.throttle.hit('totp_verify', userId);
      throw new UnauthorizedException('Code invalide ou expiré.');
    }

    await this.throttle.clear('totp_verify', userId);

    await this.prisma.userTwoFactor.update({
      where: { userId },
      data: {
        enabled: true,
        confirmedAt: new Date(),
        lastAcceptedCounter: BigInt(counter),
      },
    });

    // Le code e-mail éventuellement en attente devient sans objet : ce compte
    // ne se connectera plus par ce moyen.
    await this.prisma.loginOtp.deleteMany({ where: { userId } });

    return this.recoveryCodes.replaceAll(userId);
  }

  /**
   * Désactive le second facteur, après une authentification supplémentaire :
   * le mot de passe **et** un code TOTP valide (ou un code de récupération).
   *
   * Exiger les deux n'est pas excessif ici : désactiver le TOTP est l'opération
   * exacte que cherche à réaliser quiconque a volé une session, et c'est la
   * seule qui ramène le compte à un facteur unique. Un administrateur ne peut
   * pas désactiver du tout — son rôle l'impose (brief §2.4).
   */
  async disable(
    userId: string,
    email: string,
    roles: string[],
    password: string,
    code: string,
    currentToken: string,
  ): Promise<void> {
    if (TwoFactorService.isRequiredFor(roles)) {
      throw new BadRequestException(
        'La double authentification est obligatoire pour un compte administrateur et ne peut pas être désactivée.',
      );
    }

    if (!(await this.isEnabled(userId))) {
      throw new BadRequestException(
        "La double authentification n'est pas active sur ce compte.",
      );
    }

    await this.assertPassword(userId, password);
    await this.assertSecondFactor(userId, email, code);

    await this.prisma.$transaction([
      this.prisma.userTwoFactor.deleteMany({ where: { userId } }),
      this.prisma.twoFactorRecoveryCode.deleteMany({ where: { userId } }),
    ]);
    await this.pendingLogins.destroyAllForUser(userId);

    // Un changement de paramètre de sécurité ferme les autres sessions, comme
    // le fait déjà un changement de mot de passe : si l'opération vient d'un
    // accès volé, le légitime garde la main, et inversement la session en
    // cours n'est pas coupée sous les pieds de celui qui agit.
    await this.sessions.destroyAllForUser(userId, currentToken);
  }

  /**
   * Régénère les dix codes de récupération, après la même authentification
   * supplémentaire qu'une désactivation. Les anciens sont invalidés.
   */
  async regenerateRecoveryCodes(
    userId: string,
    email: string,
    password: string,
    code: string,
  ): Promise<string[]> {
    if (!(await this.isEnabled(userId))) {
      throw new BadRequestException(
        "La double authentification n'est pas active sur ce compte.",
      );
    }

    await this.assertPassword(userId, password);
    await this.assertSecondFactor(userId, email, code);

    return this.recoveryCodes.replaceAll(userId);
  }

  /**
   * Vérifie un code TOTP pour ce compte et enregistre l'intervalle accepté.
   *
   * Centralise l'anti-rejeu : un code dont l'intervalle est déjà enregistré est
   * refusé, même s'il reste mathématiquement valide pendant les secondes qui
   * suivent. Sans cela, un code lu par-dessus l'épaule ou intercepté resterait
   * utilisable jusqu'à la fin de sa fenêtre.
   *
   * L'écriture de `lastAcceptedCounter` est conditionnée au compteur attendu
   * (`lastAcceptedCounter: record.lastAcceptedCounter`) : deux requêtes
   * concurrentes portant le même code ne peuvent pas réussir toutes les deux,
   * c'est la base qui arbitre, pas l'ordonnancement.
   */
  async verifyCode(
    userId: string,
    email: string,
    code: string,
  ): Promise<boolean> {
    const record = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
    });

    if (!record || !record.enabled) {
      return false;
    }

    const counter = this.totp.verify(
      this.encryption.decryptWith(TOTP_KEY, record.secretEncrypted),
      email,
      code,
    );

    if (counter === null) {
      return false;
    }

    if (
      record.lastAcceptedCounter !== null &&
      BigInt(counter) <= record.lastAcceptedCounter
    ) {
      return false;
    }

    const { count } = await this.prisma.userTwoFactor.updateMany({
      where: { userId, lastAcceptedCounter: record.lastAcceptedCounter },
      data: { lastAcceptedCounter: BigInt(counter) },
    });

    return count === 1;
  }

  /** Consomme un code de récupération — délégué, exposé ici pour `AuthService`. */
  consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
    return this.recoveryCodes.consume(userId, code);
  }

  /**
   * Réinitialisation administrative (perte du téléphone), appelée par la
   * commande CLI `two-factor:reset` — jamais par une route HTTP.
   *
   * Ce choix est délibéré : une route de réinitialisation, même réservée aux
   * administrateurs, serait exactement la porte dérobée que le second facteur
   * est censé fermer — il suffirait de compromettre un seul compte
   * administrateur pour désactiver le TOTP de tous les autres. Passer par une
   * commande exige un accès au serveur, qui n'est pas quelque chose qu'on
   * obtient en volant une session.
   *
   * Tout est supprimé (secret, codes de récupération, étapes en attente) et
   * **toutes** les sessions du compte sont révoquées, celle qui agit comprise :
   * après cette opération, le compte repart d'un enrôlement vierge, et un
   * administrateur se retrouve bloqué devant `/admin/securite` jusqu'à sa
   * reconfiguration — ce qui est précisément l'effet recherché.
   */
  async resetForUser(userId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.userTwoFactor.deleteMany({ where: { userId } }),
      this.prisma.twoFactorRecoveryCode.deleteMany({ where: { userId } }),
    ]);
    await this.pendingLogins.destroyAllForUser(userId);

    await this.sessions.destroyAllForUser(userId);
    await this.throttle.clear('totp_verify', userId);
    await this.throttle.clear('recovery_verify', userId);
  }

  /** Mot de passe actuel, exigé avant toute opération de sécurité sensible. */
  private async assertPassword(
    userId: string,
    password: string,
  ): Promise<void> {
    const record = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });

    const valid = await argon2
      .verify(record.passwordHash, password)
      .catch(() => false);

    if (!valid) {
      throw new UnauthorizedException('Mot de passe actuel incorrect.');
    }
  }

  /**
   * Un code TOTP valide, ou à défaut un code de récupération : quelqu'un qui a
   * perdu son téléphone doit pouvoir désactiver le second facteur avec un code
   * de secours, sans quoi les codes de récupération ne serviraient qu'à se
   * connecter, pas à sortir de la situation.
   */
  private async assertSecondFactor(
    userId: string,
    email: string,
    code: string,
  ): Promise<void> {
    await this.guardAttempts('totp_verify', userId);

    if (await this.verifyCode(userId, email, code)) {
      await this.throttle.clear('totp_verify', userId);
      return;
    }

    if (await this.consumeRecoveryCode(userId, code)) {
      await this.throttle.clear('totp_verify', userId);
      return;
    }

    await this.throttle.hit('totp_verify', userId);
    throw new UnauthorizedException('Code invalide ou expiré.');
  }

  /**
   * Limitation par compte des tentatives de saisie d'un code. La limitation par
   * IP est portée par `AuthService` sur les routes de connexion, où l'IP est la
   * seule chose connue d'un visiteur non authentifié ; ici le compte est déjà
   * identifié par sa session, et c'est lui qu'il faut protéger.
   */
  private async guardAttempts(
    scope: 'totp_verify' | 'recovery_verify',
    identifier: string,
  ): Promise<void> {
    if (await this.throttle.isBlocked(scope, identifier)) {
      throw new HttpException(
        'Trop de tentatives. Réessayez dans 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}

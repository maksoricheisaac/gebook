import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { Prisma } from '@prisma-client/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NodeEnvironment } from '../../config/environment';
import { UserStatus } from '@prisma-client/enums';
import { TransactionalMailService } from '@modules/mail/transactional-mail.service';
import { EmailVerificationService } from './email-verification.service';
import { LoginOtpService } from './login-otp.service';
import { PasswordResetService } from './password-reset.service';
import { LoginThrottleService } from './login-throttle.service';
import {
  PendingLoginService,
  type CreatedPendingLogin,
} from './pending-login.service';
import { SessionService, type CreatedSession } from './session.service';
import { TwoFactorService } from './two-factor.service';
import {
  toAuthUserResponse,
  type AuthUserResponse,
} from './dto/auth-user.response';
import type { ChangePasswordDto } from './dto/change-password.dto';
import type { ResetPasswordDto } from './dto/reset-password.dto';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import type { UpdateProfileDto } from './dto/update-profile.dto';
import type { AuthenticatedUser, RequestMeta } from './auth.types';

export interface AuthResult {
  user: AuthUserResponse;
  session: CreatedSession;
}

/**
 * Issue possible de `register()`/`login()` : une session n'est jamais créée
 * directement par `login()` — soit l'adresse e-mail du compte reste à
 * confirmer (`verification_required`, brief §1), soit un code de connexion
 * vient d'être envoyé et reste à saisir (`otp_required`, audit
 * pré-production) — jamais un compte « à moitié connecté ». Seuls
 * `verifyEmail()` et `verifyLoginOtp()` produisent réellement `ok`.
 */
export type AuthOutcome =
  | ({ status: 'ok' } & AuthResult)
  | { status: 'verification_required'; email: string }
  | { status: 'otp_required'; email: string }
  | {
      status: 'totp_required';
      /**
       * Jeton de l'étape intermédiaire — sans session associée. Posé en cookie
       * de courte durée par `AuthController`, jamais renvoyé dans le corps de
       * la réponse : il n'a pas à transiter par du JavaScript côté client.
       */
      pendingLogin: CreatedPendingLogin;
    };

/** Rôle attribué à toute inscription publique — inchangé depuis la version PHP. */
const READER_ROLE = 'reader';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly pendingLogins: PendingLoginService,
    private readonly twoFactor: TwoFactorService,
    private readonly throttle: LoginThrottleService,
    private readonly emailVerification: EmailVerificationService,
    private readonly loginOtp: LoginOtpService,
    private readonly passwordReset: PasswordResetService,
    private readonly config: ConfigService,
    private readonly transactionalMail: TransactionalMailService,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta): Promise<AuthOutcome> {
    // Anti-abus (audit pré-production) : sans cette limite, un script pouvait
    // boucler `POST /auth/register` avec des adresses jetables sans aucune
    // friction, chaque tentative coûtant un hachage argon2 (CPU) et un envoi
    // d'e-mail de vérification. Compte chaque tentative, réussie ou non — une
    // adresse déjà prise ne doit pas être un moyen de contourner la limite.
    // Désactivé en `NODE_ENV=test` : la suite e2e crée délibérément des
    // dizaines de comptes depuis un seul client HTTP (donc une seule IP),
    // un volume qui ne représente aucun trafic d'abus réel (même principe
    // que `PaymentsService.simulate()`, gardé hors production).
    if (
      this.config.getOrThrow<NodeEnvironment>('NODE_ENV') !==
      NodeEnvironment.test
    ) {
      if (await this.throttle.isBlocked('register', meta.ip)) {
        throw new HttpException(
          'Trop de tentatives. Réessayez dans 15 minutes.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      await this.throttle.hit('register', meta.ip);
    }

    if (dto.password !== dto.passwordConfirmation) {
      throw new BadRequestException({
        message: 'Les données envoyées sont invalides.',
        errors: {
          passwordConfirmation: ['Les mots de passe ne correspondent pas.'],
        },
      });
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'Un compte existe déjà avec cette adresse e-mail.',
      );
    }

    const readerRole = await this.prisma.role.findUnique({
      where: { name: READER_ROLE },
      select: { id: true },
    });
    if (!readerRole) {
      // Ne peut arriver qu'en base mal initialisée (seed non exécuté) : reste une
      // erreur serveur, jamais une faute de l'utilisateur.
      throw new InternalServerErrorException(
        'Le rôle lecteur est absent de la base de données.',
      );
    }

    const passwordHash = await argon2.hash(dto.password);

    // Transaction : un utilisateur sans rôle ne doit jamais exister (règle métier n° 24).
    // Si l'attribution du rôle échoue, la création de l'utilisateur est annulée avec.
    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName ?? null,
          email: dto.email,
          passwordHash,
          status: UserStatus.active,
        },
      });

      await tx.userRole.create({
        data: { userId: created.id, roleId: readerRole.id },
      });

      return created;
    });

    await this.logActivity(user.id, 'auth.register', meta);

    await this.transactionalMail.sendAccountCreated({
      email: user.email,
      firstName: user.firstName,
    });

    // Aucune session n'est créée ici : le compte n'est « pleinement actif »
    // qu'une fois l'adresse e-mail confirmée (brief §1). C'est le clic sur le
    // lien envoyé qui connectera l'utilisateur (voir `verifyEmail()`).
    await this.emailVerification.send({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
    });

    return { status: 'verification_required', email: user.email };
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthOutcome> {
    if (
      (await this.throttle.isBlocked('email', dto.email)) ||
      (await this.throttle.isBlocked('ip', meta.ip))
    ) {
      throw new HttpException(
        'Trop de tentatives. Réessayez dans 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    // `argon2.verify` échoue sur un hachage vide ou d'un autre format : traité comme
    // un mot de passe invalide plutôt que comme une erreur serveur.
    const passwordValid = user
      ? await argon2.verify(user.passwordHash, dto.password).catch(() => false)
      : false;

    if (!user || user.status !== UserStatus.active || !passwordValid) {
      await this.throttle.hit('email', dto.email);
      await this.throttle.hit('ip', meta.ip);
      // Message volontairement identique que le compte existe ou non — un attaquant
      // ne doit pas pouvoir énumérer les adresses e-mail inscrites (audit §16).
      await this.logActivity(user?.id ?? null, 'auth.login.failed', meta);
      throw new UnauthorizedException(
        'Adresse e-mail ou mot de passe incorrect.',
      );
    }

    await this.throttle.clear('email', dto.email);
    await this.throttle.clear('ip', meta.ip);

    // Identifiants corrects mais adresse jamais confirmée (brief §1) : aucune
    // exception, y compris pour un compte administrateur créé avant
    // l'introduction de cette exigence — `emailVerifiedAt` est `null` pour
    // tout compte existant, quel que soit son rôle.
    if (!user.emailVerifiedAt) {
      // Un lien encore valide est déjà en attente : ne pas en émettre un
      // second. `send()` invaliderait le premier au passage (un seul lien
      // valide à la fois), ce qui casserait celui que la personne vient de
      // recevoir si elle retente une connexion avant même d'avoir ouvert sa
      // boîte mail — exactement le scénario qui rend un lien fraîchement
      // reçu « invalide » sans qu'aucun clic n'y soit pour quelque chose. Le
      // bouton « Renvoyer » de la page d'attente reste le moyen explicite
      // d'en forcer un nouveau si celui-ci est réellement perdu.
      const hasPending = await this.emailVerification.hasPendingToken(user.id);
      if (
        !hasPending &&
        !(await this.throttle.isBlocked('email_verify', user.email))
      ) {
        await this.throttle.hit('email_verify', user.email);
        await this.emailVerification.send({
          id: user.id,
          email: user.email,
          firstName: user.firstName,
        });
      }
      await this.logActivity(user.id, 'auth.login.unverified', meta);
      return { status: 'verification_required', email: user.email };
    }

    // Mot de passe correct, adresse confirmée, et second facteur TOTP actif :
    // c'est lui qui est demandé, et le code e-mail n'est pas envoyé. Une
    // application d'authentification est une preuve strictement plus forte que
    // la possession d'une boîte mail (hors ligne, non interceptable par un
    // accès à la messagerie) : la cumuler avec le code e-mail n'ajouterait que
    // de la friction. Aucune session n'est créée ici non plus — seule
    // `verifyTotp()` ou `verifyRecoveryCode()` en produit une.
    if (await this.twoFactor.isEnabled(user.id)) {
      const pendingLogin = await this.pendingLogins.create(user.id);
      await this.logActivity(user.id, 'auth.login.totp_required', meta);
      return { status: 'totp_required', pendingLogin };
    }

    // Mot de passe correct et adresse déjà confirmée, sans TOTP configuré :
    // une seconde preuve de possession de la boîte mail reste exigée avant
    // toute session (audit pré-production) — même raisonnement
    // anti-frustration que la vérification d'adresse ci-dessus, un code déjà
    // envoyé et encore valide n'est jamais recréé pour rien.
    const hasPendingOtp = await this.loginOtp.hasPendingCode(user.id);
    if (!hasPendingOtp && !(await this.throttle.isBlocked('otp', user.email))) {
      await this.throttle.hit('otp', user.email);
      await this.loginOtp.send({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
      });
    }
    await this.logActivity(user.id, 'auth.login.otp_sent', meta);

    return { status: 'otp_required', email: user.email };
  }

  /**
   * Termine une connexion en attente de code (`login()` → `otp_required`) :
   * seul ce point crée réellement la session, jamais `login()` directement.
   */
  async verifyLoginOtp(
    email: string,
    code: string,
    meta: RequestMeta,
  ): Promise<AuthResult> {
    if (await this.throttle.isBlocked('otp_verify', email)) {
      throw new HttpException(
        'Trop de tentatives. Réessayez dans 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    // Même message qu'un code invalide, que le compte existe ou non — pas de
    // canal d'énumération supplémentaire sur cette route.
    const valid = user ? await this.loginOtp.verify(user.id, code) : false;

    if (!user || user.status !== UserStatus.active || !valid) {
      await this.throttle.hit('otp_verify', email);
      await this.logActivity(user?.id ?? null, 'auth.login.otp_failed', meta);
      throw new UnauthorizedException('Code invalide ou expiré.');
    }

    await this.throttle.clear('otp_verify', email);
    await this.throttle.clear('otp', email);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.logActivity(user.id, 'auth.login.success', meta);

    const roles = await this.rolesFor(user.id);
    const session = await this.sessions.create(user.id, meta);

    return { user: toAuthUserResponse({ ...user, roles }), session };
  }

  /**
   * Termine une connexion en attente de code TOTP (`login()` →
   * `totp_required`). Avec `verifyRecoveryCode()` et `verifyLoginOtp()`, l'un
   * des trois seuls points qui créent réellement une session.
   *
   * Le compte n'est identifié que par le jeton de l'étape intermédiaire, jamais
   * par un e-mail transmis dans le corps de la requête : sans cela, la route
   * accepterait de vérifier un code pour n'importe quelle adresse et
   * redeviendrait un canal d'énumération, en plus de rendre le couplage
   * mot de passe → second facteur purement déclaratif.
   */
  async verifyTotp(
    pendingToken: string | undefined,
    code: string,
    meta: RequestMeta,
  ): Promise<AuthResult> {
    const user = await this.resolvePendingLogin(pendingToken, meta);

    await this.guardSecondFactorAttempts(user.id, meta);

    if (!(await this.twoFactor.verifyCode(user.id, user.email, code))) {
      await this.throttle.hit('totp_verify', user.id);
      await this.throttle.hit('totp_ip', meta.ip);
      await this.logActivity(user.id, 'auth.login.totp_failed', meta);
      throw new UnauthorizedException('Code invalide ou expiré.');
    }

    return this.completePendingLogin(
      user,
      pendingToken as string,
      'auth.login.totp_success',
      meta,
    );
  }

  /**
   * Termine une connexion en attente avec un code de récupération, pour
   * quelqu'un qui n'a plus son application d'authentification.
   *
   * Ne rebascule jamais vers le code e-mail (règle explicite du brief) : ce
   * serait un contournement du second facteur pour quiconque a accès à la
   * boîte mail, c'est-à-dire exactement la menace contre laquelle le TOTP a
   * été activé.
   */
  async verifyRecoveryCode(
    pendingToken: string | undefined,
    code: string,
    meta: RequestMeta,
  ): Promise<AuthResult> {
    const user = await this.resolvePendingLogin(pendingToken, meta);

    if (
      (await this.throttle.isBlocked('recovery_verify', user.id)) ||
      (await this.throttle.isBlocked('totp_ip', meta.ip))
    ) {
      throw new HttpException(
        'Trop de tentatives. Réessayez dans 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!(await this.twoFactor.consumeRecoveryCode(user.id, code))) {
      await this.throttle.hit('recovery_verify', user.id);
      await this.throttle.hit('totp_ip', meta.ip);
      await this.logActivity(user.id, 'auth.login.recovery_failed', meta);
      throw new UnauthorizedException(
        'Code de récupération invalide ou déjà utilisé.',
      );
    }

    await this.throttle.clear('recovery_verify', user.id);

    return this.completePendingLogin(
      user,
      pendingToken as string,
      'auth.login.recovery_success',
      meta,
    );
  }

  /**
   * Résout l'étape intermédiaire, ou refuse. Un jeton absent, inconnu ou
   * expiré renvoie la même erreur : la personne doit reprendre la connexion
   * depuis le mot de passe, et rien dans la réponse ne distingue « jamais
   * existé » de « expiré ».
   */
  private async resolvePendingLogin(
    pendingToken: string | undefined,
    meta: RequestMeta,
  ): Promise<{ id: string; email: string }> {
    const userId = pendingToken
      ? await this.pendingLogins.resolve(pendingToken)
      : null;

    if (!userId) {
      await this.logActivity(null, 'auth.login.totp_expired', meta);
      throw new UnauthorizedException(
        'Votre session de connexion a expiré. Veuillez vous reconnecter.',
      );
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== UserStatus.active) {
      await this.pendingLogins.consume(pendingToken as string);
      throw new UnauthorizedException("Ce compte n'est plus actif.");
    }

    return { id: user.id, email: user.email };
  }

  /**
   * Consomme l'étape intermédiaire puis ouvre la session — dans cet ordre, pour
   * qu'un jeton ne puisse jamais produire deux sessions.
   *
   * La session est entièrement neuve (nouveau jeton aléatoire, nouvelle ligne
   * `sessions`) : l'exigence « régénérer l'identifiant de session après
   * authentification complète » est structurellement satisfaite ici, puisqu'il
   * n'existait aucun identifiant de session avant ce point.
   */
  private async completePendingLogin(
    user: { id: string; email: string },
    pendingToken: string,
    action: string,
    meta: RequestMeta,
  ): Promise<AuthResult> {
    await this.pendingLogins.consume(pendingToken);
    await this.throttle.clear('totp_verify', user.id);
    await this.throttle.clear('totp_ip', meta.ip);

    const record = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.logActivity(user.id, action, meta);

    const roles = await this.rolesFor(user.id);
    const session = await this.sessions.create(user.id, meta);

    return { user: toAuthUserResponse({ ...record, roles }), session };
  }

  private async guardSecondFactorAttempts(
    userId: string,
    meta: RequestMeta,
  ): Promise<void> {
    if (
      (await this.throttle.isBlocked('totp_verify', userId)) ||
      (await this.throttle.isBlocked('totp_ip', meta.ip))
    ) {
      throw new HttpException(
        'Trop de tentatives. Réessayez dans 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Renvoi manuel du code de connexion (page « saisissez votre code », si le
   * premier e-mail n'arrive jamais). Même principe anti-énumération que
   * `resendVerification()` : réponse silencieuse que le compte existe ou non.
   */
  async resendLoginOtp(email: string, meta: RequestMeta): Promise<void> {
    if (await this.throttle.isBlocked('otp', email)) {
      return;
    }
    await this.throttle.hit('otp', email);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.emailVerifiedAt || user.status !== UserStatus.active) {
      return;
    }

    await this.loginOtp.send({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
    });
    await this.logActivity(user.id, 'auth.login.otp_resend', meta);
  }

  /**
   * Consomme le jeton du lien de vérification envoyé par e-mail : marque le
   * compte comme vérifié et connecte directement (un clic sur un lien reçu
   * par e-mail est une preuve au moins aussi forte qu'une saisie manuelle de
   * code, brief §1 — pas de double friction juste après l'inscription).
   */
  async verifyEmail(token: string, meta: RequestMeta): Promise<AuthResult> {
    const consumed = await this.emailVerification.consume(token);
    if (!consumed) {
      throw new UnauthorizedException(
        'Ce lien de vérification est invalide ou a expiré.',
      );
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: consumed.userId },
    });

    if (user.status !== UserStatus.active) {
      throw new UnauthorizedException("Ce compte n'est plus actif.");
    }

    await this.logActivity(user.id, 'auth.email.verify', meta);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const roles = await this.rolesFor(user.id);
    const session = await this.sessions.create(user.id, meta);

    return { user: toAuthUserResponse({ ...user, roles }), session };
  }

  /**
   * Renvoi manuel du lien de vérification (page « vérifiez votre boîte mail »
   * après inscription, si le premier e-mail n'est jamais arrivé). Réponse
   * volontairement identique que le compte existe ou non, et qu'il soit déjà
   * vérifié ou non : une route sans mot de passe ne doit jamais permettre de
   * deviner quelles adresses sont inscrites (même principe que le message
   * générique de `login()`).
   */
  async resendVerification(email: string, meta: RequestMeta): Promise<void> {
    if (await this.throttle.isBlocked('email_verify', email)) {
      return;
    }
    await this.throttle.hit('email_verify', email);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt || user.status !== UserStatus.active) {
      return;
    }

    await this.emailVerification.send({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
    });
    await this.logActivity(user.id, 'auth.email.verify.resend', meta);
  }

  /**
   * Modifie prénom/nom/e-mail du compte connecté — jamais son rôle ni son
   * statut, qui n'appartiennent pas à ce que « ses informations autorisées »
   * recouvre.
   */
  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
    meta: RequestMeta,
  ): Promise<AuthUserResponse> {
    const updated = await this.prisma.user
      .update({
        where: { id: userId },
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName ?? null,
          email: dto.email,
        },
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw new ConflictException(
            'Un compte existe déjà avec cette adresse e-mail.',
          );
        }
        throw error;
      });

    await this.logActivity(userId, 'auth.profile.update', meta);

    const roles = await this.rolesFor(userId);
    return toAuthUserResponse({ ...updated, roles });
  }

  /**
   * Demande d'un lien de réinitialisation (« mot de passe oublié »).
   *
   * Ne dit jamais si le compte existe. Un compte inconnu, non vérifié ou
   * suspendu produit exactement la même réponse qu'un envoi réussi : une route
   * sans mot de passe ne doit pas permettre de deviner quelles adresses sont
   * inscrites — même principe que `resendVerification()` et que le message
   * générique de `login()`.
   *
   * Le mot de passe actuel reste valable : seul le lien ouvre le changement.
   * Demander un lien pour l'adresse de quelqu'un d'autre ne l'empêche donc pas
   * de se connecter.
   */
  async requestPasswordReset(email: string, meta: RequestMeta): Promise<void> {
    // Double compteur, comme la connexion : par adresse pour ne pas bombarder
    // une boîte mail, par IP pour qu'un attaquant ne parcoure pas une liste
    // d'adresses en changeant seulement de cible.
    if (
      (await this.throttle.isBlocked('password_reset', email)) ||
      (await this.throttle.isBlocked('password_reset_ip', meta.ip))
    ) {
      return;
    }
    await this.throttle.hit('password_reset', email);
    await this.throttle.hit('password_reset_ip', meta.ip);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.emailVerifiedAt || user.status !== UserStatus.active) {
      return;
    }

    await this.passwordReset.send({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
    });
    await this.logActivity(user.id, 'auth.password.reset_request', meta);
  }

  /**
   * Choix du nouveau mot de passe depuis le lien reçu par e-mail.
   *
   * Trois conséquences, et aucune n'est optionnelle :
   *
   * 1. **toutes** les sessions du compte sont révoquées, sans exception — à la
   *    différence de `changePassword()`, qui épargne la session courante.
   *    Celui qui réinitialise n'est pas connecté, et celui qui l'est peut être
   *    précisément la personne dont on reprend le compte ;
   * 2. aucune session n'est ouverte en retour. Le lien prouve la possession de
   *    la boîte mail, pas le second facteur : ouvrir une session ici
   *    contournerait le TOTP d'un compte protégé. La connexion normale suit,
   *    avec ses propres exigences ;
   * 3. l'adresse est considérée comme vérifiée si elle ne l'était pas : avoir
   *    ouvert ce lien le prouve autant qu'un clic sur le lien d'inscription.
   *
   * Un jeton inconnu ou expiré renvoie la même erreur, sans distinguer les
   * deux cas : savoir qu'un jeton a existé n'apporte rien à son porteur
   * légitime et renseigne celui qui en essaie au hasard.
   */
  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta): Promise<void> {
    if (dto.password !== dto.passwordConfirmation) {
      throw new BadRequestException({
        message: 'Les données envoyées sont invalides.',
        errors: {
          passwordConfirmation: ['Les mots de passe ne correspondent pas.'],
        },
      });
    }

    // Par IP seulement : il n'y a pas d'adresse à compter ici, et le jeton a
    // 256 bits d'entropie — la limite sert à ce que la route ne devienne pas
    // un banc d'essai gratuit, pas à protéger le jeton lui-même.
    if (await this.throttle.isBlocked('password_reset_ip', meta.ip)) {
      throw new HttpException(
        'Trop de tentatives. Réessayez dans 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const consumed = await this.passwordReset.consume(dto.token);
    if (!consumed) {
      await this.throttle.hit('password_reset_ip', meta.ip);
      throw new UnauthorizedException('Ce lien est invalide ou a expiré.');
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: consumed.userId },
      select: { id: true, status: true, emailVerifiedAt: true },
    });

    if (user.status !== UserStatus.active) {
      throw new UnauthorizedException("Ce compte n'est plus actif.");
    }

    const passwordHash = await argon2.hash(dto.password);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        ...(user.emailVerifiedAt ? {} : { emailVerifiedAt: new Date() }),
      },
    });

    await this.sessions.destroyAllForUser(user.id);
    await this.throttle.clear('email', user.id);
    await this.logActivity(user.id, 'auth.password.reset', meta);
  }

  /**
   * Changement de mot de passe (compte déjà authentifié).
   *
   * Exige le mot de passe actuel — un jeton de session volé ne suffit pas à
   * lui seul à changer le mot de passe, il faut aussi connaître le secret
   * actuel (défense en profondeur, même logique que la reconfirmation à
   * l'inscription). Le nouveau mot de passe n'est jamais journalisé ni
   * renvoyé : seul son hachage argon2 est écrit en base (règle n° 24 —
   * `passwordHash` ne sort jamais d'un DTO de réponse).
   */
  async changePassword(
    user: AuthenticatedUser,
    dto: ChangePasswordDto,
    currentToken: string,
    meta: RequestMeta,
  ): Promise<void> {
    if (dto.newPassword !== dto.newPasswordConfirmation) {
      throw new BadRequestException({
        message: 'Les données envoyées sont invalides.',
        errors: {
          newPasswordConfirmation: ['Les mots de passe ne correspondent pas.'],
        },
      });
    }

    const record = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true },
    });

    const currentValid = await argon2
      .verify(record.passwordHash, dto.currentPassword)
      .catch(() => false);
    if (!currentValid) {
      throw new UnauthorizedException('Mot de passe actuel incorrect.');
    }

    const passwordHash = await argon2.hash(dto.newPassword);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    // Toute autre session active est révoquée : un mot de passe changé doit
    // fermer l'accès à quiconque avait volé le précédent, immédiatement, pas
    // seulement à sa prochaine expiration naturelle. La session courante
    // survit — changer son mot de passe ne doit pas se déconnecter soi-même.
    await this.sessions.destroyAllForUser(user.id, currentToken);

    await this.logActivity(user.id, 'auth.password.change', meta);
  }

  async logout(
    token: string,
    userId: string | null,
    meta: RequestMeta,
  ): Promise<void> {
    await this.sessions.destroy(token);
    if (userId) {
      await this.logActivity(userId, 'auth.logout', meta);
    }
  }

  /**
   * Journalise un changement de paramètre de sécurité (activation,
   * désactivation, régénération des codes de récupération).
   *
   * Exposé pour `AuthController`, qui pilote ces opérations via
   * `TwoFactorService` : la journalisation vit ici, avec celle de toutes les
   * autres étapes d'authentification, plutôt que d'être dupliquée dans un
   * second service — une seule table, un seul point d'écriture, et les
   * événements de sécurité restent lisibles dans l'ordre sur une même ligne
   * de temps.
   */
  logSecurityEvent(
    userId: string,
    action: string,
    meta: RequestMeta,
  ): Promise<void> {
    return this.logActivity(userId, action, meta);
  }

  private async rolesFor(userId: string): Promise<string[]> {
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId },
      select: { role: { select: { name: true } } },
    });
    return userRoles.map((userRole) => userRole.role.name);
  }

  private async logActivity(
    userId: string | null,
    action: string,
    meta: RequestMeta,
  ): Promise<void> {
    // INSERT brut, pas `.create()` : voir le commentaire de
    // `ActivityLogService.record()` (même raison — éviter que le RETURNING
    // implicite d'un `.create()` exige un contexte RLS que ce point d'appel
    // n'a pas encore, en particulier lors d'un login échoué où `userId` est
    // `null` par construction).
    await this.prisma.$executeRaw`
      INSERT INTO activity_logs (id, user_id, action, ip_address, created_at)
      VALUES (${randomUUID()}::uuid, ${userId}::uuid, ${action}, ${meta.ip}, now())
    `;
  }
}

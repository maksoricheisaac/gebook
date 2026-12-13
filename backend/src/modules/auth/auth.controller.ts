import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import type { CreatedSession } from './session.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendLoginOtpDto } from './dto/resend-login-otp.dto';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { VerifyLoginOtpDto } from './dto/verify-login-otp.dto';
import { ConfirmTwoFactorDto } from './dto/confirm-two-factor.dto';
import { DisableTwoFactorDto } from './dto/disable-two-factor.dto';
import { VerifyRecoveryCodeDto } from './dto/verify-recovery-code.dto';
import { VerifyTotpDto } from './dto/verify-totp.dto';
import {
  toTwoFactorStatusResponse,
  type RecoveryCodesResponse,
  type TwoFactorStatusResponse,
} from './dto/two-factor.response';
import {
  TwoFactorService,
  type TwoFactorEnrollment,
} from './two-factor.service';
import {
  toAuthUserResponse,
  type AuthUserResponse,
} from './dto/auth-user.response';
import { AuthGuard } from './guards/auth.guard';
import { TurnstileGuard } from './guards/turnstile.guard';
import {
  clearedPendingLoginCookieOptions,
  clearedSessionCookieOptions,
  PENDING_LOGIN_COOKIE_NAME,
  pendingLoginCookieOptions,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from './session-cookie';
import type { AuthenticatedUser, RequestMeta } from './auth.types';

/** Réponse d'inscription/connexion quand l'adresse e-mail reste à confirmer
 * (brief §1) — pas une erreur, un état d'attente distinct. */
export interface VerificationRequiredResponse {
  status: 'verification_required';
  email: string;
}

/** Réponse de connexion quand un code vient d'être envoyé par e-mail (audit
 * pré-production) — mot de passe et adresse déjà vérifiés, il ne manque que
 * le code pour obtenir une session. */
export interface OtpRequiredResponse {
  status: 'otp_required';
  email: string;
}

/** Réponse de connexion quand le compte est protégé par TOTP : le code est
 * attendu, et le jeton de l'étape intermédiaire est parti en cookie `httpOnly`
 * — jamais dans ce corps de réponse. */
export interface TotpRequiredResponse {
  status: 'totp_required';
}

export type LoginResponse =
  | { status: 'ok'; user: AuthUserResponse }
  | VerificationRequiredResponse
  | OtpRequiredResponse
  | TotpRequiredResponse;

/**
 * Authentification publique.
 *
 * Regroupée dans un seul contrôleur : inscription, connexion, déconnexion et lecture
 * de l'utilisateur courant se lisent ensemble et partagent la même mécanique de
 * cookie. L'administration des comptes (blocage, changement de rôle) vivra dans un
 * contrôleur d'administration séparé, avec ses propres guards.
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly twoFactor: TwoFactorService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(TurnstileGuard)
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    const outcome = await this.auth.register(dto, requestMeta(request));
    return this.applyOutcome(outcome, response);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(TurnstileGuard)
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    const outcome = await this.auth.login(dto, requestMeta(request));
    return this.applyOutcome(outcome, response);
  }

  /**
   * Consomme le lien reçu par e-mail : vérifie l'adresse et connecte
   * directement (brief §1). En `POST`, jamais `GET` — un lien cliqué depuis
   * un client mail est parfois pré-chargé automatiquement par un filtre
   * antispam, ce qui consommerait le jeton avant même que la personne ne
   * clique ; la page frontend soumet ce jeton explicitement.
   */
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUserResponse> {
    const { user, session } = await this.auth.verifyEmail(
      dto.token,
      requestMeta(request),
    );
    response.cookie(
      SESSION_COOKIE_NAME,
      session.token,
      sessionCookieOptions(session.expiresAt),
    );
    return user;
  }

  /**
   * Renvoi manuel du lien, depuis la page « vérifiez votre boîte mail ».
   * Toujours `204`, que le compte existe ou non, ou soit déjà vérifié —
   * voir `AuthService.resendVerification()`.
   */
  @Post('verify-email/resend')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resendVerification(
    @Body() dto: ResendVerificationDto,
    @Req() request: Request,
  ): Promise<void> {
    await this.auth.resendVerification(dto.email, requestMeta(request));
  }

  /**
   * Demande d'un lien de réinitialisation (« mot de passe oublié »).
   *
   * Toujours `204`, que le compte existe ou non, soit non vérifié ou
   * suspendu : cette route n'a pas de mot de passe à opposer, elle ne doit donc
   * pas permettre de savoir quelles adresses sont inscrites — voir
   * `AuthService.requestPasswordReset()`.
   */
  @Post('password/forgot')
  @HttpCode(HttpStatus.NO_CONTENT)
  async requestPasswordReset(
    @Body() dto: RequestPasswordResetDto,
    @Req() request: Request,
  ): Promise<void> {
    await this.auth.requestPasswordReset(dto.email, requestMeta(request));
  }

  /**
   * Choix du nouveau mot de passe depuis le lien reçu par e-mail.
   *
   * Ne pose **aucun** cookie de session, volontairement : le lien prouve la
   * possession de la boîte mail, pas le second facteur. Ouvrir une session ici
   * contournerait le TOTP d'un compte protégé. La connexion normale suit, avec
   * ses propres exigences.
   */
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() request: Request,
  ): Promise<void> {
    await this.auth.resetPassword(dto, requestMeta(request));
  }

  /**
   * Termine une connexion en attente de code (`POST /auth/login` →
   * `otp_required`) : seule cette route pose réellement le cookie de session
   * après une connexion par mot de passe.
   */
  @Post('login/otp')
  @HttpCode(HttpStatus.OK)
  async verifyLoginOtp(
    @Body() dto: VerifyLoginOtpDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUserResponse> {
    const { user, session } = await this.auth.verifyLoginOtp(
      dto.email,
      dto.code,
      requestMeta(request),
    );
    response.cookie(
      SESSION_COOKIE_NAME,
      session.token,
      sessionCookieOptions(session.expiresAt),
    );
    return user;
  }

  /**
   * Renvoi manuel du code, depuis la page « saisissez votre code ». Toujours
   * `204`, que le compte existe ou non — voir `AuthService.resendLoginOtp()`.
   */
  @Post('login/otp/resend')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resendLoginOtp(
    @Body() dto: ResendLoginOtpDto,
    @Req() request: Request,
  ): Promise<void> {
    await this.auth.resendLoginOtp(dto.email, requestMeta(request));
  }

  /**
   * Termine une connexion protégée par TOTP. Le compte vient du cookie de
   * l'étape intermédiaire, jamais du corps de la requête.
   */
  @Post('login/totp')
  @HttpCode(HttpStatus.OK)
  async verifyTotp(
    @Body() dto: VerifyTotpDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUserResponse> {
    return this.completeSecondFactor(
      (pendingToken, meta) =>
        this.auth.verifyTotp(pendingToken, dto.code, meta),
      request,
      response,
    );
  }

  /**
   * Termine une connexion avec un code de récupération, pour qui n'a plus son
   * application d'authentification. Ne renvoie jamais vers le code e-mail —
   * ce serait un contournement du second facteur.
   */
  @Post('login/recovery-code')
  @HttpCode(HttpStatus.OK)
  async verifyRecoveryCode(
    @Body() dto: VerifyRecoveryCodeDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUserResponse> {
    return this.completeSecondFactor(
      (pendingToken, meta) =>
        this.auth.verifyRecoveryCode(pendingToken, dto.code, meta),
      request,
      response,
    );
  }

  /**
   * Pose la session et efface le cookie de l'étape intermédiaire, commun aux
   * deux routes ci-dessus : le jeton en attente n'a plus aucune raison de
   * survivre à la session qu'il vient de produire.
   */
  private async completeSecondFactor(
    verify: (
      pendingToken: string | undefined,
      meta: RequestMeta,
    ) => Promise<{ user: AuthUserResponse; session: CreatedSession }>,
    request: Request,
    response: Response,
  ): Promise<AuthUserResponse> {
    const pendingToken = (
      request.cookies as Record<string, string> | undefined
    )?.[PENDING_LOGIN_COOKIE_NAME];

    const { user, session } = await verify(pendingToken, requestMeta(request));

    response.clearCookie(
      PENDING_LOGIN_COOKIE_NAME,
      clearedPendingLoginCookieOptions(),
    );
    response.cookie(
      SESSION_COOKIE_NAME,
      session.token,
      sessionCookieOptions(session.expiresAt),
    );

    return user;
  }

  // -------------------------------------------------------------------
  // Double authentification (TOTP) — compte déjà connecté
  // -------------------------------------------------------------------

  /**
   * État de la protection du compte connecté. Ne renvoie ni secret ni code :
   * seulement l'état d'activation, sa date, l'obligation éventuelle liée au
   * rôle et le nombre de codes de récupération restants.
   */
  @Get('me/2fa')
  @UseGuards(AuthGuard)
  async twoFactorStatus(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<TwoFactorStatusResponse> {
    return toTwoFactorStatusResponse(
      await this.twoFactor.status(user.id, user.roles),
    );
  }

  /**
   * Démarre l'enrôlement : renvoie le QR Code et la clé de saisie manuelle.
   *
   * C'est la seule route de toute l'API qui expose un secret TOTP, et elle ne
   * le fait que tant que l'enrôlement n'est pas confirmé — le secret doit bien
   * atteindre le téléphone d'une manière ou d'une autre. La protection n'est
   * **pas** activée par cet appel : voir `POST /auth/me/2fa/confirm`.
   */
  @Post('me/2fa')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  async startTwoFactorEnrollment(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<TwoFactorEnrollment> {
    return this.twoFactor.startEnrollment(user.id, user.email);
  }

  /**
   * Confirme l'enrôlement par la saisie d'un premier code et active la
   * protection. Remet les dix codes de récupération — l'unique occasion de les
   * voir.
   */
  @Post('me/2fa/confirm')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  async confirmTwoFactor(
    @Body() dto: ConfirmTwoFactorDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<RecoveryCodesResponse> {
    const recoveryCodes = await this.twoFactor.confirmEnrollment(
      user.id,
      user.email,
      dto.code,
    );
    await this.auth.logSecurityEvent(
      user.id,
      'auth.2fa.enabled',
      requestMeta(request),
    );

    return { recoveryCodes };
  }

  /**
   * Désactive la protection, après mot de passe **et** code valide. Refusée
   * pour un administrateur, dont le rôle l'impose.
   */
  @Post('me/2fa/disable')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard)
  async disableTwoFactor(
    @Body() dto: DisableTwoFactorDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<void> {
    const token = this.sessionToken(request);

    await this.twoFactor.disable(
      user.id,
      user.email,
      user.roles,
      dto.password,
      dto.code,
      token,
    );
    await this.auth.logSecurityEvent(
      user.id,
      'auth.2fa.disabled',
      requestMeta(request),
    );
  }

  /** Régénère les dix codes de récupération et invalide les anciens. */
  @Post('me/2fa/recovery-codes')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  async regenerateRecoveryCodes(
    @Body() dto: DisableTwoFactorDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<RecoveryCodesResponse> {
    const recoveryCodes = await this.twoFactor.regenerateRecoveryCodes(
      user.id,
      user.email,
      dto.password,
      dto.code,
    );
    await this.auth.logSecurityEvent(
      user.id,
      'auth.2fa.recovery_codes_regenerated',
      requestMeta(request),
    );

    return { recoveryCodes };
  }

  /**
   * Jeton de session de la requête courante. `AuthGuard` l'a déjà résolu, il
   * est donc forcément présent — mais on ne suppose jamais un type que
   * l'assertion du guard ne garantit pas formellement (même raisonnement que
   * `changePassword()`).
   */
  private sessionToken(request: Request): string {
    const token = (request.cookies as Record<string, string> | undefined)?.[
      SESSION_COOKIE_NAME
    ];
    if (!token) {
      throw new UnauthorizedException('Session invalide.');
    }
    return token;
  }

  private applyOutcome(
    outcome: Awaited<ReturnType<AuthService['login']>>,
    response: Response,
  ): LoginResponse {
    if (
      outcome.status === 'verification_required' ||
      outcome.status === 'otp_required'
    ) {
      return outcome;
    }
    if (outcome.status === 'totp_required') {
      response.cookie(
        PENDING_LOGIN_COOKIE_NAME,
        outcome.pendingLogin.token,
        pendingLoginCookieOptions(outcome.pendingLogin.expiresAt),
      );
      // Le jeton lui-même ne figure pas dans la réponse : le navigateur le
      // renverra de toute façon au prochain appel, et rien côté client n'a
      // besoin de le lire.
      return { status: 'totp_required' };
    }
    response.cookie(
      SESSION_COOKIE_NAME,
      outcome.session.token,
      sessionCookieOptions(outcome.session.expiresAt),
    );
    return { status: 'ok', user: outcome.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request & { user?: AuthenticatedUser },
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = (request.cookies as Record<string, string> | undefined)?.[
      SESSION_COOKIE_NAME
    ];

    // Idempotent : appeler `/auth/logout` sans session valide ne doit pas échouer,
    // seulement ne rien avoir à faire. Le cookie est effacé dans tous les cas.
    if (token) {
      await this.auth.logout(token, null, requestMeta(request));
    }

    response.clearCookie(SESSION_COOKIE_NAME, clearedSessionCookieOptions());
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthenticatedUser): AuthUserResponse {
    return toAuthUserResponse(user);
  }

  @Patch('me')
  @UseGuards(AuthGuard)
  updateMe(
    @Body() dto: UpdateProfileDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<AuthUserResponse> {
    return this.auth.updateProfile(user.id, dto, requestMeta(request));
  }

  @Post('me/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard)
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<void> {
    // `AuthGuard` a déjà résolu `user` depuis ce même cookie : il est donc
    // forcément présent ici — voir `sessionToken()`.
    await this.auth.changePassword(
      user,
      dto,
      this.sessionToken(request),
      requestMeta(request),
    );
  }
}

export function requestMeta(request: Request): RequestMeta {
  return {
    ip: request.ip ?? request.socket.remoteAddress ?? 'unknown',
    userAgent: request.headers['user-agent'],
  };
}

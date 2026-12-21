import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CryptoModule } from '@common/crypto/crypto.module';
import { MailModule } from '@modules/mail/mail.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailVerificationService } from './email-verification.service';
import { AuthGuard } from './guards/auth.guard';
import { OptionalAuthGuard } from './guards/optional-auth.guard';
import { OriginGuard } from './guards/origin.guard';
import { RolesGuard } from './guards/roles.guard';
import { LoginOtpService } from './login-otp.service';
import { LoginThrottleService } from './login-throttle.service';
import { PasswordResetService } from './password-reset.service';
import { PendingLoginService } from './pending-login.service';
import { RecoveryCodeService } from './recovery-code.service';
import { SessionService } from './session.service';
import { TotpService } from './totp.service';
import { TwoFactorService } from './two-factor.service';
import { TurnstileGuard } from './guards/turnstile.guard';
import { TurnstileService } from './turnstile.service';

@Module({
  imports: [MailModule, CryptoModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionService,
    LoginThrottleService,
    EmailVerificationService,
    LoginOtpService,
    PasswordResetService,
    PendingLoginService,
    RecoveryCodeService,
    TotpService,
    TwoFactorService,
    AuthGuard,
    OptionalAuthGuard,
    RolesGuard,
    TurnstileService,
    TurnstileGuard,
    // Global : toute méthode d'écriture, présente ou future, est vérifiée sans
    // wiring supplémentaire (voir le commentaire d'`OriginGuard`).
    { provide: APP_GUARD, useClass: OriginGuard },
  ],
  exports: [
    AuthGuard,
    OptionalAuthGuard,
    RolesGuard,
    SessionService,
    LoginThrottleService,
    // Exporté pour la commande CLI de réinitialisation administrative
    // (`scripts/two-factor-reset.ts`), qui amorce le contexte Nest pour
    // réutiliser exactement la même logique que l'application — plutôt que de
    // réécrire les suppressions et la révocation de sessions en SQL, où elles
    // divergeraient à la première évolution.
    TwoFactorService,
  ],
})
export class AuthModule {}

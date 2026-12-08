import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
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
import { SessionService } from './session.service';
import { TurnstileGuard } from './guards/turnstile.guard';
import { TurnstileService } from './turnstile.service';

@Module({
  imports: [MailModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionService,
    LoginThrottleService,
    EmailVerificationService,
    LoginOtpService,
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
  ],
})
export class AuthModule {}

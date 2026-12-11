import { Module } from '@nestjs/common';
import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { CryptoModule } from '@common/crypto/crypto.module';
import { AuthModule } from '@modules/auth/auth.module';
import { CommissionsModule } from '@modules/commissions/commissions.module';
import { MailModule } from '@modules/mail/mail.module';
import { AdminPaymentProvidersController } from './admin-payment-providers.controller';
import { AdminPaymentProvidersService } from './admin-payment-providers.service';
import { AdminPaymentsController } from './admin-payments.controller';
import { FakePaymentDriver } from './drivers/fake-payment.driver';
import { FakePayoutDriver } from './drivers/fake-payout.driver';
import { SasPayPaymentDriver } from './drivers/saspay-payment.driver';
import { SasPayPayoutDriver } from './drivers/saspay-payout.driver';
import { PAYMENT_DRIVER } from './payment-driver';
import { PaymentDriverRegistry } from './payment-driver.registry';
import { PaymentNotifierService } from './payment-notifier.service';
import { PaymentRefundService } from './payment-refund.service';
import { PaymentWebhookService } from './payment-webhook.service';
import { PAYOUT_DRIVER } from './payout-driver';
import { PayoutDriverRegistry } from './payout-driver.registry';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { ProviderConfigService } from './provider-config.service';
import { WebhooksController } from './webhooks.controller';

/**
 * Ajouter un prestataire consiste à écrire un pilote, puis à l'ajouter aux
 * `providers` et à la liste enregistrée sous `PAYMENT_DRIVER`/`PAYOUT_DRIVER`.
 * Aucun autre fichier ne change : ni le service, ni les contrôleurs, ni le
 * frontend (règle n° 22). Les deux registres sont indépendants (brief §1) :
 * un pilote peut n'exister que côté pay-in, que côté payout, ou des deux.
 */
@Module({
  imports: [
    AuthModule,
    CommissionsModule,
    CryptoModule,
    MailModule,
    ActivityLogModule,
  ],
  controllers: [
    PaymentsController,
    AdminPaymentsController,
    AdminPaymentProvidersController,
    WebhooksController,
  ],
  providers: [
    PaymentsService,
    PaymentWebhookService,
    PaymentRefundService,
    PaymentNotifierService,
    PaymentDriverRegistry,
    PayoutDriverRegistry,
    AdminPaymentProvidersService,
    ProviderConfigService,
    FakePaymentDriver,
    FakePayoutDriver,
    SasPayPaymentDriver,
    SasPayPayoutDriver,
    {
      provide: PAYMENT_DRIVER,
      useFactory: (fake: FakePaymentDriver, saspay: SasPayPaymentDriver) => [
        fake,
        saspay,
      ],
      inject: [FakePaymentDriver, SasPayPaymentDriver],
    },
    {
      provide: PAYOUT_DRIVER,
      useFactory: (fake: FakePayoutDriver, saspay: SasPayPayoutDriver) => [
        fake,
        saspay,
      ],
      inject: [FakePayoutDriver, SasPayPayoutDriver],
    },
  ],
  exports: [PayoutDriverRegistry, ProviderConfigService],
})
export class PaymentsModule {}

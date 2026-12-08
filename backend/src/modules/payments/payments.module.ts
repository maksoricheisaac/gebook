import { Module } from '@nestjs/common';
import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { CryptoModule } from '@common/crypto/crypto.module';
import { AuthModule } from '@modules/auth/auth.module';
import { CommissionsModule } from '@modules/commissions/commissions.module';
import { MailModule } from '@modules/mail/mail.module';
import { AdminPaymentProvidersController } from './admin-payment-providers.controller';
import { AdminPaymentProvidersService } from './admin-payment-providers.service';
import { AdminPaymentsController } from './admin-payments.controller';
import { CinetPayPaymentDriver } from './drivers/cinetpay-payment.driver';
import { FakePaymentDriver } from './drivers/fake-payment.driver';
import { FakePayoutDriver } from './drivers/fake-payout.driver';
import { FeexPayPaymentDriver } from './drivers/feexpay-payment.driver';
import { FeexPayPayoutDriver } from './drivers/feexpay-payout.driver';
import { OpenPayPaymentDriver } from './drivers/openpay-payment.driver';
import { PawaPayPaymentDriver } from './drivers/pawapay-payment.driver';
import { PawaPayPayoutDriver } from './drivers/pawapay-payout.driver';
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
    CinetPayPaymentDriver,
    FeexPayPaymentDriver,
    FeexPayPayoutDriver,
    OpenPayPaymentDriver,
    PawaPayPaymentDriver,
    PawaPayPayoutDriver,
    {
      provide: PAYMENT_DRIVER,
      useFactory: (
        fake: FakePaymentDriver,
        cinetpay: CinetPayPaymentDriver,
        feexpay: FeexPayPaymentDriver,
        openpay: OpenPayPaymentDriver,
        pawapay: PawaPayPaymentDriver,
      ) => [fake, cinetpay, feexpay, openpay, pawapay],
      inject: [
        FakePaymentDriver,
        CinetPayPaymentDriver,
        FeexPayPaymentDriver,
        OpenPayPaymentDriver,
        PawaPayPaymentDriver,
      ],
    },
    {
      provide: PAYOUT_DRIVER,
      useFactory: (
        fake: FakePayoutDriver,
        feexpay: FeexPayPayoutDriver,
        pawapay: PawaPayPayoutDriver,
      ) => [fake, feexpay, pawapay],
      inject: [FakePayoutDriver, FeexPayPayoutDriver, PawaPayPayoutDriver],
    },
  ],
  exports: [PayoutDriverRegistry, ProviderConfigService],
})
export class PaymentsModule {}

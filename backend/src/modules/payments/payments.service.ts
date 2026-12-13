import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma-client/client';
import type { Payment } from '@prisma-client/client';
import {
  OrderStatus,
  PaymentStatus,
  ProviderStatus,
} from '@prisma-client/enums';
import { NodeEnvironment } from '../../config/environment';
import { PrismaService } from '../../prisma/prisma.service';
import { buildRlsContext } from '../../prisma/rls-context';
import { ActivityLogService } from '@modules/activity-log/activity-log.service';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import {
  FAKE_PROVIDER_CODE,
  FakePaymentDriver,
} from './drivers/fake-payment.driver';
import type { InitializePaymentDto } from './dto/initialize-payment.dto';
import {
  toPaymentResponse,
  type PaymentResponse,
} from './dto/payment.response';
import type { SimulatePaymentDto } from './dto/simulate-payment.dto';
import { toMinorUnits } from './money';
import type { PaymentChannel, WebhookAccepted } from './payment-driver';
import { PaymentDriverRegistry } from './payment-driver.registry';
import { PaymentWebhookService } from './payment-webhook.service';
import {
  isUncertainProviderError,
  PaymentRejectedByProvider,
} from './provider-errors';

const PAYABLE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.pending,
  OrderStatus.awaiting_payment,
  OrderStatus.failed,
];

const IN_FLIGHT_PAYMENT_STATUSES: readonly PaymentStatus[] = [
  PaymentStatus.initialized,
  PaymentStatus.pending,
];

const UNREFERENCED_ATTEMPT_TTL_MS = 10 * 60 * 1000;

const READER_FIXABLE_REJECTIONS = new Set([
  'ERR_INVALID_AMOUNT',
  'ERR_INVALID_PHONE_NUMBER',
  'ERR_INSUFFICIENT_BALANCE',
]);

const FINAL_PAYMENT_STATUSES: readonly PaymentStatus[] = [
  PaymentStatus.successful,
  PaymentStatus.failed,
  PaymentStatus.cancelled,
  PaymentStatus.refunded,
];

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly drivers: PaymentDriverRegistry,
    private readonly fakeDriver: FakePaymentDriver,
    private readonly activityLog: ActivityLogService,
    private readonly webhooks: PaymentWebhookService,
  ) {}

  async initialize(
    dto: InitializePaymentDto,
    user: AuthenticatedUser,
  ): Promise<PaymentResponse> {
    const ctx = buildRlsContext(user);

    const order = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.order.findUnique({
        where: { orderNumber: dto.orderNumber },
        include: {
          user: {
            select: {
              email: true,
              // SasPay exige `first_name`/`last_name` dans l'objet `customer`
              // de `softpay`, et le numéro enregistré sert de repli quand le
              // lecteur n'en saisit pas d'autre au moment de payer.
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
          items: { select: { tenantId: true } },
        },
      }),
    );

    if (!order || order.userId !== user.id) {
      throw new NotFoundException("Cette commande n'existe pas.");
    }

    if (!PAYABLE_ORDER_STATUSES.includes(order.status)) {
      throw new BadRequestException(
        order.status === OrderStatus.paid
          ? 'Cette commande est déjà réglée.'
          : 'Cette commande ne peut plus être payée.',
      );
    }

    const provider = await this.resolveProvider(dto.providerCode);

    const inFlight = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.payment.findFirst({
        where: {
          orderId: order.id,
          paymentProviderId: provider.id,
          status: { in: [...IN_FLIGHT_PAYMENT_STATUSES] },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );

    if (inFlight && !this.isAbandonedAttempt(inFlight)) {
      return toPaymentResponse(inFlight, provider.code);
    }

    if (inFlight) {
      await this.prisma.withRlsContext(ctx, (tx) =>
        tx.payment.update({
          where: { id: inFlight.id },
          data: { status: PaymentStatus.failed },
        }),
      );
      this.logger.warn(
        JSON.stringify({
          event: 'payment.attempt_abandoned',
          provider: provider.code,
          paymentId: inFlight.id,
        }),
      );
    }

    let payment: Payment;
    try {
      payment = await this.prisma.withRlsContext(ctx, (tx) =>
        tx.payment.create({
          data: {
            orderId: order.id,
            paymentProviderId: provider.id,
            idempotencyKey: randomUUID(),
            expectedAmount: order.totalAmount,
            currency: order.currency,
            status: PaymentStatus.initialized,
          },
        }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const winner = await this.prisma.withRlsContext(ctx, (tx) =>
          tx.payment.findFirst({
            where: {
              orderId: order.id,
              paymentProviderId: provider.id,
              status: { in: [...IN_FLIGHT_PAYMENT_STATUSES] },
            },
            orderBy: { createdAt: 'desc' },
          }),
        );
        if (winner) return toPaymentResponse(winner, provider.code);
      }
      throw error;
    }

    const driver = this.drivers.resolve(provider.code);

    let initialized;
    try {
      initialized = await driver.initialize({
        idempotencyKey: payment.idempotencyKey ?? payment.id,
        orderNumber: order.orderNumber,
        amountMinor: toMinorUnits(order.totalAmount),
        currency: order.currency,
        customerEmail: order.user.email,
        returnUrl: `${this.frontendUrl()}/paiement/${order.orderNumber}`,
        // Le numéro saisi au moment du paiement l'emporte sur celui du
        // profil : c'est ce téléphone-là qui recevra le push.
        customerPhone: dto.customerPhone ?? order.user.phone ?? undefined,
        channel: dto.providerChannel,
        customerFirstName: order.user.firstName,
        customerLastName: order.user.lastName ?? undefined,
        otp: dto.otp,
      });
    } catch (error) {
      if (isUncertainProviderError(error)) {
        this.logger.error(
          JSON.stringify({
            event: 'payment.initiation_uncertain',
            provider: provider.code,
            paymentId: payment.id,
            orderNumber: order.orderNumber,
            error: error instanceof Error ? error.name : 'unknown',
          }),
        );
        throw new ServiceUnavailableException(
          "Votre demande de paiement est en cours de vérification auprès de l'opérateur. Ne la relancez pas : patientez quelques minutes puis consultez l'état de votre commande.",
        );
      }

      await this.prisma.withRlsContext(ctx, (tx) =>
        tx.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.failed },
        }),
      );

      if (error instanceof PaymentRejectedByProvider) {
        this.logger.warn(
          JSON.stringify({
            event: 'payment.initiation_rejected',
            provider: provider.code,
            paymentId: payment.id,
            errorCode: error.code,
          }),
        );
        if (READER_FIXABLE_REJECTIONS.has(error.code)) {
          throw new BadRequestException(error.userMessage);
        }
        throw new ServiceUnavailableException(error.userMessage);
      }

      this.logger.error(
        `Initialisation refusée par le prestataire « ${provider.code} ».`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        "Le service de paiement n'a pas répondu. Veuillez réessayer dans un instant.",
      );
    }

    const updated = await this.prisma.withRlsContext(ctx, async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          providerTransactionId: initialized.providerTransactionId,
          providerReference: initialized.providerReference,
          checkoutUrl: initialized.checkoutUrl,
          rawResponse: initialized.raw as Prisma.InputJsonValue,
          status: PaymentStatus.pending,
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.awaiting_payment },
      });
      return updatedPayment;
    });

    await this.activityLog.recordForOrder(
      {
        userId: user.id,
        action: 'payment.initialize',
        entityType: 'payment',
        entityId: payment.id,
      },
      order.items,
    );

    return toPaymentResponse(updated, provider.code);
  }

  async syncStatus(
    paymentId: string,
    user: AuthenticatedUser,
  ): Promise<PaymentResponse> {
    const ctx = buildRlsContext(user);

    const payment = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.payment.findUnique({
        where: { id: paymentId },
        include: {
          order: { select: { userId: true } },
          paymentProvider: { select: { id: true, code: true } },
        },
      }),
    );

    if (!payment || payment.order.userId !== user.id) {
      throw new NotFoundException("Cette tentative de paiement n'existe pas.");
    }

    const providerCode = payment.paymentProvider.code;

    if (
      FINAL_PAYMENT_STATUSES.includes(payment.status) ||
      !payment.providerTransactionId
    ) {
      return toPaymentResponse(payment, providerCode);
    }

    let verification;
    try {
      verification = await this.drivers
        .resolve(providerCode)
        .verify(payment.providerTransactionId);
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: 'payment.status_check_failed',
          provider: providerCode,
          paymentId: payment.id,
          error: error instanceof Error ? error.name : 'unknown',
        }),
      );
      throw new ServiceUnavailableException(
        'Impossible de vérifier le paiement pour le moment. Veuillez réessayer dans un instant.',
      );
    }

    if (verification.outcome === 'pending') {
      return toPaymentResponse(payment, providerCode);
    }

    const outcome = verification.outcome;
    const accepted: WebhookAccepted = {
      signatureValid: true,
      eventId: `status-check:${payment.providerTransactionId}:${outcome}:${randomUUID()}`,
      eventType: `payment.${outcome}`,
      transactionId: payment.providerTransactionId,
      outcome,
      paidAmountMinor: verification.paidAmountMinor,
      feeMinor: verification.feeMinor,
      paymentMethod: payment.paymentMethod,
      payload: { source: 'status-check', verification: verification.raw },
    };

    await this.webhooks.processVerification(
      payment.paymentProvider.id,
      accepted,
    );

    const refreshed = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    );
    return toPaymentResponse(refreshed, providerCode);
  }

  private isAbandonedAttempt(payment: Payment): boolean {
    return (
      payment.status === PaymentStatus.initialized &&
      !payment.providerTransactionId &&
      Date.now() - payment.createdAt.getTime() > UNREFERENCED_ATTEMPT_TTL_MS
    );
  }

  async listForOrder(
    orderNumber: string,
    user: AuthenticatedUser,
  ): Promise<PaymentResponse[]> {
    const ctx = buildRlsContext(user);

    const order = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.order.findUnique({
        where: { orderNumber },
        select: { id: true, userId: true },
      }),
    );

    if (!order || order.userId !== user.id) {
      throw new NotFoundException("Cette commande n'existe pas.");
    }

    const payments = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.payment.findMany({
        where: { orderId: order.id },
        include: { paymentProvider: { select: { code: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    );

    return payments.map((payment) =>
      toPaymentResponse(payment, payment.paymentProvider.code),
    );
  }

  async simulate(
    paymentId: string,
    dto: SimulatePaymentDto,
    user: AuthenticatedUser,
  ): Promise<{ received: true }> {
    if (
      this.config.getOrThrow<NodeEnvironment>('NODE_ENV') ===
      NodeEnvironment.production
    ) {
      throw new ForbiddenException(
        'La simulation de paiement est désactivée en production.',
      );
    }

    const payment = await this.prisma.withRlsContext(
      buildRlsContext(user),
      (tx) =>
        tx.payment.findUnique({
          where: { id: paymentId },
          include: {
            order: { select: { userId: true } },
            paymentProvider: { select: { code: true } },
          },
        }),
    );

    if (!payment || payment.order.userId !== user.id) {
      throw new NotFoundException("Cette tentative de paiement n'existe pas.");
    }

    if (payment.paymentProvider.code !== FAKE_PROVIDER_CODE) {
      throw new ForbiddenException(
        'Seul le prestataire de simulation accepte un règlement simulé.',
      );
    }

    const rawBody = Buffer.from(
      JSON.stringify({
        eventId: `evt_${randomUUID()}`,
        eventType: `payment.${dto.outcome}`,
        transactionId: payment.providerTransactionId,
        status: dto.outcome,
        amountMinor: toMinorUnits(payment.expectedAmount),
        feeMinor: 0,
        paymentMethod: 'simulation',
      }),
      'utf8',
    );

    return this.webhooks.handleWebhook(
      FAKE_PROVIDER_CODE,
      rawBody,
      this.fakeDriver.signWebhook(rawBody),
    );
  }

  /**
   * Canaux de paiement proposables au lecteur chez le prestataire par défaut.
   *
   * Le cœur ne sait pas ce qu'est un « réseau Mobile Money » : il demande au
   * pilote, qui seul connaît son prestataire (règle n° 22). Un prestataire
   * sans choix de canal (le pilote de simulation) n'implémente pas la méthode
   * et renvoie donc une liste vide — le frontend n'affiche alors aucun
   * sélecteur, au lieu d'un menu vide.
   *
   * Une panne du prestataire ne doit pas empêcher d'afficher la page de
   * règlement : l'erreur est journalisée et la liste revient vide, à charge
   * pour le lecteur de réessayer.
   */
  async listChannels(): Promise<PaymentChannel[]> {
    const provider = await this.resolveProvider();
    const driver = this.drivers.resolve(provider.code);

    if (!driver.listChannels) return [];

    try {
      return await driver.listChannels();
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: 'payment.channels_unavailable',
          provider: provider.code,
          error: error instanceof Error ? error.name : 'unknown',
        }),
      );
      return [];
    }
  }

  private async resolveProvider(
    requestedCode?: string,
  ): Promise<{ id: string; code: string }> {
    const code = requestedCode ?? (await this.defaultProviderCode());

    const provider = await this.prisma.paymentProvider.findFirst({
      where: { code, deletedAt: null },
      select: { id: true, code: true, status: true },
    });

    if (!provider || provider.status !== ProviderStatus.active) {
      throw new BadRequestException(
        "Ce moyen de paiement n'est pas disponible.",
      );
    }

    this.drivers.resolve(provider.code);

    return { id: provider.id, code: provider.code };
  }

  private async defaultProviderCode(): Promise<string> {
    const setting = await this.prisma.setting.findUnique({
      where: { settingKey: 'default_payment_provider' },
      select: { settingValue: true },
    });

    if (!setting?.settingValue) {
      throw new ServiceUnavailableException(
        "Aucun prestataire de paiement n'est configuré.",
      );
    }

    return setting.settingValue;
  }

  private frontendUrl(): string {
    return this.config.getOrThrow<string[]>('CORS_ORIGINS')[0];
  }
}

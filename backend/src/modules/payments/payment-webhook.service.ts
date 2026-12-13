import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import type { Order, OrderItem, Payment } from '@prisma-client/client';
import {
  DeliveryType,
  EventProcessingStatus,
  OrderStatus,
  PaymentStatus,
} from '@prisma-client/enums';
import { PrismaService } from '../../prisma/prisma.service';
import { SYSTEM_CONTEXT } from '../../prisma/rls-context';
import { CommissionsService } from '@modules/commissions/commissions.service';
import { assertOrderTransitionAllowed } from '@modules/orders/order-status';
import { fromMinorUnits, toMinorUnits } from './money';
import type {
  PaymentOutcome,
  WebhookAccepted,
  WebhookParseResult,
} from './payment-driver';
import { PaymentDriverRegistry } from './payment-driver.registry';
import { PaymentNotifierService } from './payment-notifier.service';

const OUTCOME_TO_PAYMENT_STATUS: Record<PaymentOutcome, PaymentStatus> = {
  successful: PaymentStatus.successful,
  failed: PaymentStatus.failed,
  cancelled: PaymentStatus.cancelled,
};

const OUTCOME_TO_ORDER_STATUS: Record<PaymentOutcome, OrderStatus> = {
  successful: OrderStatus.paid,
  failed: OrderStatus.failed,
  cancelled: OrderStatus.cancelled,
};

type OrderWithItems = Order & {
  items: Array<OrderItem & { workFormat: { deliveryType: DeliveryType } }>;
};

const orderWithItems = {
  items: { include: { workFormat: { select: { deliveryType: true } } } },
};

/**
 * Réception des webhooks, journalisation des événements, vérification
 * d'idempotence et engagement transactionnel d'une issue de paiement.
 */
@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly drivers: PaymentDriverRegistry,
    private readonly commissions: CommissionsService,
    private readonly notifier: PaymentNotifierService,
  ) {}

  /**
   * Séquence de traitement d'une notification, dans l'ordre de l'audit §33 :
   * enregistrer avant de traiter, confier l'idempotence à la contrainte unique,
   * vérifier montant + transition, et engager paiement/commande/accès/commissions
   * en une seule transaction.
   */
  async handleWebhook(
    providerCode: string,
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<{ received: true }> {
    const provider = await this.prisma.paymentProvider.findUnique({
      where: { code: providerCode },
    });
    if (!provider) {
      throw new NotFoundException('Prestataire de paiement inconnu.');
    }

    const driver = this.drivers.resolve(provider.code);
    const parsed = await driver.parseWebhook(rawBody, headers);

    const event = await this.recordEvent(provider.id, parsed);
    if (!event) {
      return { received: true };
    }

    if (!parsed.signatureValid) {
      await this.closeEvent(
        event.id,
        EventProcessingStatus.failed,
        parsed.reason,
      );
      this.logger.warn(
        `Notification refusée pour « ${provider.code} » : ${parsed.reason}`,
      );
      throw new BadRequestException('Notification de paiement refusée.');
    }

    // Signature vérifiée, mais rien à appliquer (événement d'une autre famille,
    // statut encore non définitif). La trace est conservée en base et la réponse
    // est un accusé de réception : refuser ici déclencherait cinq réessais et
    // afficherait en échec, chez le prestataire, une livraison valide.
    if (parsed.outcome === null) {
      await this.closeEvent(
        event.id,
        EventProcessingStatus.ignored,
        parsed.reason,
      );
      this.logger.log(
        `Notification sans effet pour « ${provider.code} » : ${parsed.reason}`,
      );
      return { received: true };
    }

    return this.processAccepted(event.id, parsed);
  }

  /**
   * Point d'entrée partagé pour la synchronisation manuelle (`syncStatus`) :
   * emprunte exactement les mêmes garde-fous qu'un webhook vérifié.
   */
  async processVerification(
    providerId: string,
    accepted: WebhookAccepted,
  ): Promise<void> {
    const event = await this.recordEvent(providerId, accepted);
    if (!event) return;

    try {
      await this.processAccepted(event.id, accepted);
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error;
    }
  }

  private async processAccepted(
    eventId: string,
    parsed: WebhookAccepted,
  ): Promise<{ received: true }> {
    const payment = await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
      tx.payment.findUnique({
        where: { providerTransactionId: parsed.transactionId },
        include: { order: { include: orderWithItems } },
      }),
    );

    if (!payment) {
      await this.closeEvent(
        eventId,
        EventProcessingStatus.ignored,
        'Aucune tentative de paiement ne correspond à cette transaction.',
      );
      return { received: true };
    }

    await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
      tx.paymentEvent.update({
        where: { id: eventId },
        data: { paymentId: payment.id },
      }),
    );

    if (payment.status === PaymentStatus.successful) {
      await this.closeEvent(
        eventId,
        EventProcessingStatus.ignored,
        'Ce paiement est déjà confirmé.',
      );
      return { received: true };
    }

    if (
      parsed.outcome === 'successful' &&
      parsed.paidAmountMinor !== toMinorUnits(payment.expectedAmount)
    ) {
      const message = `Montant notifié (${parsed.paidAmountMinor}) différent du montant attendu (${toMinorUnits(payment.expectedAmount)}).`;
      await this.closeEvent(eventId, EventProcessingStatus.failed, message);
      this.logger.error(`Paiement ${payment.id} refusé : ${message}`);
      throw new BadRequestException('Montant de paiement incohérent.');
    }

    const nextOrderStatus = OUTCOME_TO_ORDER_STATUS[parsed.outcome];
    try {
      assertOrderTransitionAllowed(payment.order.status, nextOrderStatus);
    } catch {
      await this.closeEvent(
        eventId,
        EventProcessingStatus.ignored,
        `Commande en statut « ${payment.order.status} » : notification sans effet.`,
      );
      return { received: true };
    }

    const applied = await this.applyOutcome(
      eventId,
      payment,
      payment.order,
      parsed,
    );
    if (applied) {
      await this.notifier.notifyPaymentOutcome(
        payment.order.id,
        parsed.outcome,
      );
    }

    return { received: true };
  }

  private async applyOutcome(
    eventId: string,
    payment: Payment,
    order: OrderWithItems,
    parsed: WebhookAccepted,
  ): Promise<boolean> {
    const succeeded = parsed.outcome === 'successful';
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyRlsContext(tx, SYSTEM_CONTEXT);

      const claimed = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: {
            notIn: [PaymentStatus.successful, PaymentStatus.refunded],
          },
        },
        data: {
          status: OUTCOME_TO_PAYMENT_STATUS[parsed.outcome],
          paidAmount: succeeded
            ? fromMinorUnits(parsed.paidAmountMinor)
            : undefined,
          providerFee: succeeded ? fromMinorUnits(parsed.feeMinor) : undefined,
          paymentMethod: parsed.paymentMethod,
          paidAt: succeeded ? now : undefined,
          rawResponse: parsed.payload as Prisma.InputJsonValue,
        },
      });

      if (claimed.count === 0) {
        await tx.paymentEvent.update({
          where: { id: eventId },
          data: {
            processingStatus: EventProcessingStatus.ignored,
            errorMessage: 'Ce paiement a déjà été traité.',
            processedAt: new Date(),
          },
        });
        return false;
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OUTCOME_TO_ORDER_STATUS[parsed.outcome],
          paidAt: succeeded ? now : undefined,
          ...(parsed.outcome === 'cancelled' && { cancelledAt: now }),
        },
      });

      if (succeeded) {
        const digitalItems = order.items.filter(
          (item) =>
            item.workFormat.deliveryType === DeliveryType.digital_download,
        );

        if (digitalItems.length > 0) {
          await tx.readerLibrary.createMany({
            data: digitalItems.map((item) => ({
              userId: order.userId,
              orderItemId: item.id,
              workId: item.workId,
              workFormatId: item.workFormatId,
            })),
          });
        }

        await this.commissions.freezeForOrder(tx, {
          items: order.items,
          providerFee: fromMinorUnits(parsed.feeMinor),
          soldAt: now,
        });
      }

      await tx.paymentEvent.update({
        where: { id: eventId },
        data: {
          processingStatus: EventProcessingStatus.processed,
          processedAt: new Date(),
        },
      });
      return true;
    });
  }

  private async recordEvent(
    providerId: string,
    parsed: WebhookParseResult,
  ): Promise<{ id: string } | null> {
    try {
      return await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.paymentEvent.create({
          data: {
            paymentProviderId: providerId,
            eventId: parsed.eventId,
            eventType: parsed.eventType,
            payload: parsed.payload ?? {},
            signatureValid: parsed.signatureValid,
            processingStatus: EventProcessingStatus.received,
          },
          select: { id: true },
        }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null;
      }
      throw error;
    }
  }

  private async closeEvent(
    eventId: string,
    status: EventProcessingStatus,
    message: string,
  ): Promise<void> {
    await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
      tx.paymentEvent.update({
        where: { id: eventId },
        data: {
          processingStatus: status,
          errorMessage: message,
          processedAt: new Date(),
        },
      }),
    );
  }
}

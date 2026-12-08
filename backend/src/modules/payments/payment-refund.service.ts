import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AccessStatus,
  OrderStatus,
  PaymentStatus,
  PayoutStatus,
} from '@prisma-client/enums';
import { PrismaService } from '../../prisma/prisma.service';
import type { RlsContext } from '../../prisma/rls-context';
import { ActivityLogService } from '@modules/activity-log/activity-log.service';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import {
  toOrderResponse,
  type OrderResponse,
} from '@modules/orders/dto/order.response';
import { assertOrderTransitionAllowed } from '@modules/orders/order-status';
import type { RefundOrderDto } from './dto/refund-order.dto';
import { toMinorUnits } from './money';
import { PaymentDriverRegistry } from './payment-driver.registry';
import { PaymentNotifierService } from './payment-notifier.service';

/**
 * Remboursement intégral d'une commande réglée : appel au prestataire puis
 * mise à jour atomique paiement / accès lecteur / répartitions / commande.
 */
@Injectable()
export class PaymentRefundService {
  private readonly logger = new Logger(PaymentRefundService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly drivers: PaymentDriverRegistry,
    private readonly activityLog: ActivityLogService,
    private readonly notifier: PaymentNotifierService,
  ) {}

  async refund(
    orderId: string,
    dto: RefundOrderDto,
    admin: AuthenticatedUser,
  ): Promise<OrderResponse> {
    const ctx: RlsContext = {
      userId: admin.id,
      tenantId: null,
      isPlatformAdmin: true,
    };

    const order = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.order.findUnique({
        where: { id: orderId },
        include: { items: { select: { id: true } } },
      }),
    );

    if (!order) {
      throw new NotFoundException("Cette commande n'existe pas.");
    }

    assertOrderTransitionAllowed(order.status, OrderStatus.refunded);

    const payment = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.payment.findFirst({
        where: { orderId: order.id, status: PaymentStatus.successful },
        include: { paymentProvider: true },
        orderBy: { paidAt: 'desc' },
      }),
    );

    if (!payment?.providerTransactionId) {
      throw new BadRequestException(
        "Cette commande n'a aucun paiement confirmé à rembourser.",
      );
    }

    const driver = this.drivers.resolve(payment.paymentProvider.code);

    if (
      !driver.capabilities.supportsRefund ||
      !payment.paymentProvider.supportsRefund
    ) {
      throw new BadRequestException(
        'Ce prestataire de paiement ne gère pas le remboursement en ligne.',
      );
    }

    const refundedAmount = payment.paidAmount ?? payment.expectedAmount;

    let result;
    try {
      result = await driver.refund(
        payment.providerTransactionId,
        toMinorUnits(refundedAmount),
      );
    } catch (error) {
      this.logger.error(
        `Remboursement refusé par le prestataire « ${payment.paymentProvider.code} » pour le paiement ${payment.id}.`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        "Le prestataire n'a pas pu traiter le remboursement. Aucune modification n'a été enregistrée.",
      );
    }

    if (!result.refunded) {
      throw new ServiceUnavailableException(
        'Le prestataire a refusé le remboursement.',
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.prisma.applyRlsContext(tx, ctx);
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.refunded },
      });

      await tx.readerLibrary.updateMany({
        where: {
          orderItemId: { in: order.items.map((item) => item.id) },
          accessStatus: AccessStatus.active,
        },
        data: { accessStatus: AccessStatus.revoked, revokedAt: now },
      });

      await tx.saleDistribution.updateMany({
        where: {
          orderItemId: { in: order.items.map((item) => item.id) },
          payoutStatus: { in: [PayoutStatus.pending, PayoutStatus.available] },
        },
        data: { payoutStatus: PayoutStatus.cancelled },
      });

      return tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.refunded },
        include: { items: true },
      });
    });

    await this.activityLog.recordForOrder(
      {
        userId: admin.id,
        action: 'admin.order.refund',
        entityType: 'order',
        entityId: order.id,
        description: dto.reason,
      },
      updated.items,
    );

    await this.notifier.notifyRefundCompleted(
      updated.userId,
      updated.orderNumber,
      refundedAmount,
    );

    return toOrderResponse(updated);
  }
}

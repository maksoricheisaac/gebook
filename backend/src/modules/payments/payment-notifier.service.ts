import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SYSTEM_CONTEXT } from '../../prisma/rls-context';
import { TransactionalMailService } from '@modules/mail/transactional-mail.service';
import type { PaymentOutcome } from './payment-driver';

/**
 * Notifications transactionnelles liées aux événements de paiement et de
 * remboursement, exécutées après commit des écritures en base.
 */
@Injectable()
export class PaymentNotifierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactionalMail: TransactionalMailService,
  ) {}

  async notifyPaymentOutcome(
    orderId: string,
    outcome: PaymentOutcome,
  ): Promise<void> {
    const order = await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
      tx.order.findUnique({
        where: { id: orderId },
        include: {
          user: { select: { email: true, firstName: true } },
          items: { select: { id: true, workTitle: true } },
        },
      }),
    );
    if (!order) return;

    const buyer = order.user;
    const orderSummary = {
      orderNumber: order.orderNumber,
      totalAmount: order.totalAmount.toFixed(2),
      currency: 'XAF',
    };

    if (outcome === 'successful') {
      await this.transactionalMail.sendPaymentConfirmation(buyer, orderSummary);

      const digitalTitles = order.items.map((item) => item.workTitle);
      if (digitalTitles.length > 0) {
        await this.transactionalMail.sendDigitalBooksAvailable(
          buyer,
          digitalTitles,
        );
      }

      const sales = await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.saleDistribution.findMany({
          where: { orderItemId: { in: order.items.map((item) => item.id) } },
          include: {
            author: {
              select: {
                penName: true,
                user: { select: { email: true, firstName: true } },
              },
            },
            orderItem: { select: { workTitle: true } },
          },
        }),
      );
      for (const sale of sales) {
        if (!sale.author.user) continue;
        await this.transactionalMail.sendNewSale(
          sale.author.user,
          sale.orderItem.workTitle,
          sale.authorNetAmount.toFixed(2),
          'XAF',
        );
      }
    } else {
      await this.transactionalMail.sendPaymentFailed(buyer, orderSummary);
    }
  }

  async notifyRefundCompleted(
    userId: string,
    orderNumber: string,
    refundedAmount: Prisma.Decimal,
  ): Promise<void> {
    const buyer = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, firstName: true },
    });
    if (!buyer) return;

    await this.transactionalMail.sendRefundCompleted(buyer, {
      orderNumber,
      totalAmount: refundedAmount.toFixed(2),
      currency: 'XAF',
    });
  }
}

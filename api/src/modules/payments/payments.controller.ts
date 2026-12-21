import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import type { PaymentChannel } from './payment-driver';
import { InitializePaymentDto } from './dto/initialize-payment.dto';
import type { PaymentResponse } from './dto/payment.response';
import { SimulatePaymentDto } from './dto/simulate-payment.dto';
import { PaymentsService } from './payments.service';

/**
 * Routes de paiement destinées au lecteur connecté. Aucun rôle particulier :
 * chacun paie ses propres commandes, la propriété étant vérifiée dans le service.
 */
@ApiTags('payments')
@Controller()
@UseGuards(AuthGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('payments')
  @HttpCode(HttpStatus.CREATED)
  initialize(
    @Body() dto: InitializePaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PaymentResponse> {
    return this.payments.initialize(dto, user);
  }

  /**
   * Relit l'état chez le prestataire et synchronise la commande. À appeler à
   * intervalle borné par le frontend tant que le statut vaut `pending`.
   */
  @Post('payments/:id/status')
  @HttpCode(HttpStatus.OK)
  syncStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PaymentResponse> {
    return this.payments.syncStatus(id, user);
  }

  /**
   * Canaux de paiement (opérateurs Mobile Money) proposables pour cette
   * commande, tels que le prestataire les déclare — jamais une liste écrite en
   * dur côté GeBook, qui dépendrait du compte marchand et des pays ouverts.
   */
  @Get('payments/channels')
  listChannels(): Promise<PaymentChannel[]> {
    return this.payments.listChannels();
  }

  @Get('orders/:orderNumber/payments')
  listForOrder(
    @Param('orderNumber') orderNumber: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PaymentResponse[]> {
    return this.payments.listForOrder(orderNumber, user);
  }

  /** Réservée au prestataire factice et interdite en production. */
  @Post('payments/:id/simulate')
  @HttpCode(HttpStatus.OK)
  simulate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SimulatePaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ received: true }> {
    return this.payments.simulate(id, dto, user);
  }
}

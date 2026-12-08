import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { CurrentTenant } from '@modules/tenants/decorators/current-tenant.decorator';
import { TenantAccessGuard } from '@modules/tenants/guards/tenant-access.guard';
import type { TenantContext } from '@modules/tenants/tenant-context';
import {
  PayoutBalanceResponse,
  PayoutResponse,
  RequestPayoutDto,
} from './dto/payout.dto';
import { PayoutsService } from './payouts.service';

/** Retraits de l'espace actif — même garde que `TenantSettingsController`. */
@ApiTags('payouts')
@Controller('admin/tenant/payouts')
@UseGuards(AuthGuard, TenantAccessGuard)
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get('balance')
  balance(
    @CurrentUser() admin: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<PayoutBalanceResponse> {
    return this.payouts.balance(admin, tenant);
  }

  @Get()
  list(
    @CurrentUser() admin: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<PayoutResponse[]> {
    return this.payouts.listMine(admin, tenant);
  }

  @Post()
  request(
    @Body() dto: RequestPayoutDto,
    @CurrentUser() admin: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<PayoutResponse> {
    return this.payouts.request(dto, admin, tenant);
  }
}

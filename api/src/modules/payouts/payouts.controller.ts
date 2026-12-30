import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { PaginatedResponse } from '@common/pagination/pagination.query';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { CurrentTenant } from '@common/tenancy/current-tenant.decorator';
import { TenantAccessGuard } from '@modules/tenants/guards/tenant-access.guard';
import type { TenantContext } from '@common/tenancy/tenant-context';
import {
  ListPayoutsQuery,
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
    @Query() query: ListPayoutsQuery,
  ): Promise<PaginatedResponse<PayoutResponse>> {
    return this.payouts.listMine(admin, tenant, query);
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

import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { PaginatedResponse } from '@common/pagination/pagination.query';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { Roles } from '@modules/auth/decorators/roles.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import { RolesGuard } from '@modules/auth/guards/roles.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { AdminPayoutsService } from './admin-payouts.service';
import {
  ListPayoutsQuery,
  MarkPayoutPaidDto,
  PayoutResponse,
  RejectPayoutDto,
} from './dto/payout.dto';

/** Approbation/refus/versement des demandes de retrait — plateforme uniquement. */
@ApiTags('admin/payouts')
@Controller('admin/payouts')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminPayoutsController {
  constructor(private readonly payouts: AdminPayoutsService) {}

  @Get()
  list(
    @Query() query: ListPayoutsQuery,
  ): Promise<PaginatedResponse<PayoutResponse>> {
    return this.payouts.list(query);
  }

  @Patch(':id/approve')
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<PayoutResponse> {
    return this.payouts.approve(id, admin.id);
  }

  @Patch(':id/reject')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectPayoutDto,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<PayoutResponse> {
    return this.payouts.reject(id, dto, admin.id);
  }

  @Patch(':id/mark-paid')
  markPaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkPayoutPaidDto,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<PayoutResponse> {
    return this.payouts.markPaid(id, dto, admin.id);
  }
}

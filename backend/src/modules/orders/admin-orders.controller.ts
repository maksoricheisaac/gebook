import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { Roles } from '@modules/auth/decorators/roles.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import { RolesGuard } from '@modules/auth/guards/roles.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import {
  AdminListOrdersQuery,
  type PaginatedOrdersResponse,
} from './dto/list-orders.query';
import type {
  AdminOrderResponse,
  AdminOrderStats,
  OrderResponse,
} from './dto/order.response';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrdersService } from './orders.service';

@ApiTags('admin/orders')
@Controller('admin/orders')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(
    @Query() query: AdminListOrdersQuery,
  ): Promise<PaginatedOrdersResponse<AdminOrderResponse>> {
    return this.orders.listForAdmin(query);
  }

  @Get('stats')
  stats(): Promise<AdminOrderStats> {
    return this.orders.statsForAdmin();
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<AdminOrderResponse> {
    return this.orders.findOneForAdmin(id);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<OrderResponse> {
    return this.orders.updateStatus(id, dto, admin.id);
  }
}

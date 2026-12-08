import { IsEnum } from 'class-validator';
import { OrderStatus } from '@prisma-client/enums';

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}

import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { OrderStatus } from '@prisma-client/enums';
import {
  PaginatedResponse,
  PaginationQuery,
} from '@common/pagination/pagination.query';

const SORTABLE_FIELDS = ['createdAt', 'totalAmount', 'orderNumber'] as const;
export type OrderSortField = (typeof SORTABLE_FIELDS)[number];

export class ListOrdersQuery extends PaginationQuery {}

export class AdminListOrdersQuery extends ListOrdersQuery {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  /** Numéro de commande, e-mail ou nom du client — insensible à la casse. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(SORTABLE_FIELDS)
  sortBy?: OrderSortField;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir?: 'asc' | 'desc';
}

/** @deprecated Garder le nom le temps que les appelants basculent. */
export type PaginatedOrdersResponse<T> = PaginatedResponse<T>;

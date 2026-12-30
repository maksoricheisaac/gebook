import {
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQuery } from '@common/pagination/pagination.query';

/** Pagination et filtres de la lecture du journal d'activité (`ActivityLogService.list`). */
export class ListActivityLogQuery extends PaginationQuery {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  entityType?: string;

  /** Filtre par tenant — ignoré pour un owner/admin de tenant, qui ne voit déjà que le sien. */
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQuery } from '@common/pagination/pagination.query';

/** Paramètres de l'annuaire public des espaces (`GET /tenants/public`). */
export class ListTenantsPublicQuery extends PaginationQuery {
  /** Recherche par nom d'espace — insensible à la casse. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

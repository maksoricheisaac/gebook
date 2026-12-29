import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

import { DateRangeQuery } from './date-range.query';

/**
 * Période et plafond de la répartition des ventes par œuvre (tâche B12b).
 *
 * `limit` sert les deux usages du document validé avec la même route : les
 * cinq meilleures ventes de la vue d'ensemble, et le tableau complet de
 * l'écran « Finances ». Le service le borne de toute façon.
 */
export class WorkSalesQuery extends DateRangeQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La limite doit être un entier.' })
  @Min(1, { message: 'La limite doit valoir au moins 1.' })
  @Max(100, { message: 'La limite ne peut pas dépasser 100.' })
  limit?: number;
}

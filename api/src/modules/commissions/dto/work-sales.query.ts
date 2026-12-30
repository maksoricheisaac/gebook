import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

import { DateRangeQuery } from './date-range.query';

/**
 * Période et pagination de la répartition des ventes par œuvre (tâche B12b).
 *
 * `page`/`perPage` remplacent l'ancien `limit`, qui servait les deux usages du
 * document validé — les cinq meilleures ventes de la vue d'ensemble
 * (`perPage=5`) et le tableau de l'écran « Finances ». Un plafond seul
 * tronquait ce tableau en silence dès la centième œuvre vendue : il montrait
 * cent lignes sans jamais dire qu'il en existait deux cents.
 *
 * Les deux champs sont recopiés plutôt qu'hérités de `PaginationQuery` :
 * `DateRangeQuery` est déjà la classe parente.
 */
export class WorkSalesQuery extends DateRangeQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le numéro de page doit être un entier.' })
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: 'La taille de page ne peut pas dépasser 100 éléments.' })
  perPage: number = 20;
}

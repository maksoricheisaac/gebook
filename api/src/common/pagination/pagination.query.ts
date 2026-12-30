import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * Pagination serveur — la base commune à toutes les listes.
 *
 * Six DTO recopiaient les mêmes décorateurs au mot près, et trois modules
 * redéclaraient la même forme de réponse (`AdminPaginatedResponse`,
 * `PaginatedOrdersResponse`, un objet anonyme pour les règles de commission).
 * Une règle recopiée finit toujours par diverger : le plafond de page était
 * déjà annoncé avec un message dans trois fichiers et sans message dans trois
 * autres.
 *
 * Le plafond `perPage` n'est pas un confort d'affichage mais une protection :
 * sans lui, `?perPage=100000` ferait charger une table entière en mémoire.
 */
export class PaginationQuery {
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

/** Métadonnées rendues avec chaque page. */
export interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

/** Forme de réponse de toute liste paginée. */
export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

/**
 * `totalPages` vaut au minimum 1 : une liste vide a toujours une page, celle
 * qu'on est en train de regarder. Annoncer 0 ferait afficher « page 1 sur 0 ».
 */
export function paginationMeta(
  page: number,
  perPage: number,
  total: number,
): PaginationMeta {
  return {
    page,
    perPage,
    total,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  };
}

/** `skip`/`take` Prisma correspondant à la page demandée. */
export function paginationSlice(query: { page: number; perPage: number }): {
  skip: number;
  take: number;
} {
  return {
    skip: (query.page - 1) * query.perPage,
    take: query.perPage,
  };
}

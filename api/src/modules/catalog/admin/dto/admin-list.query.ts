import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { WorkStatus } from '@prisma-client/enums';
import {
  PaginatedResponse,
  PaginationQuery,
} from '@common/pagination/pagination.query';

/** Pagination et recherche partagées par les listes d'administration du catalogue. */
export class AdminListQuery extends PaginationQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }): string => String(value ?? '').trim())
  q?: string;
}

/** @deprecated Garder le nom le temps que les appelants basculent. */
export type AdminPaginatedResponse<T> = PaginatedResponse<T>;

/**
 * Liste des œuvres, filtrable par auteur ou par catégorie — pages de détail
 * d'un auteur ou d'une catégorie (brief admin).
 */
export class AdminListWorksQuery extends AdminListQuery {
  @IsOptional()
  @IsString()
  authorId?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  /**
   * Statut éditorial — onglets « Toutes / Publiées / En relecture /
   * Brouillons » des espaces éditeur et auteur (document validé).
   *
   * `@IsEnum` plutôt qu'une chaîne libre : la valeur part directement dans un
   * `where` Prisma, et une liste fermée vaut mieux qu'une validation de forme.
   * Le filtre ne donne accès à rien de neuf — RLS décide déjà quelles œuvres
   * cette personne peut lire, statut ou pas.
   */
  @IsOptional()
  @IsEnum(WorkStatus, {
    message: 'Statut d’œuvre inconnu.',
  })
  status?: WorkStatus;
}

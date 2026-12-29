import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { WorkStatus } from '@prisma-client/enums';

/** Pagination et recherche partagées par les listes d'administration du catalogue. */
export class AdminListQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }): string => String(value ?? '').trim())
  q?: string;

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

export interface AdminPaginatedResponse<T> {
  data: T[];
  meta: { page: number; perPage: number; total: number; totalPages: number };
}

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

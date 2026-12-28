import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ContentLocale, FormatType } from '@prisma-client/enums';
import { ACCEPTED_FORMAT_TYPES } from '../accepted-format-types';

/**
 * Ordres de tri publics du catalogue.
 *
 *   - `featured` : l'ordre historique — les œuvres mises en avant d'abord, dans
 *     la priorité fixée par le SuperAdmin, puis les plus récentes. C'est la
 *     valeur par défaut, pour que le contrat de l'API ne change pas pour les
 *     appelants existants (vitrine d'un espace, profil d'auteur…).
 *   - `newest` : strictement la date de publication, décroissante. La mise en
 *     avant n'y joue aucun rôle : c'est ce que « Nouveautés » doit vouloir dire.
 *
 * Volontairement pas de tri par prix : le prix d'une œuvre n'est pas une colonne
 * de `Work` mais le minimum de ses formats disponibles, et PostgreSQL ne peut pas
 * l'ordonner via Prisma sans une requête écrite à la main. L'ajouter réclamerait
 * une vue ou une colonne dénormalisée — une tâche en soi, pas un effet de bord.
 */
export const WORKS_SORTS = ['featured', 'newest'] as const;

export type WorksSort = (typeof WORKS_SORTS)[number];

/**
 * Paramètres de recherche du catalogue public.
 *
 * La pagination est obligatoire côté serveur : l'ancienne version chargeait la
 * totalité du catalogue à chaque affichage, ce qui tenait uniquement parce qu'il
 * comptait quatre livres inventés.
 */
export class ListWorksQuery {
  /** Recherche libre sur le titre, le nom de l'auteur et la catégorie. */
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'La recherche est limitée à 100 caractères.' })
  @Transform(({ value }): string => String(value ?? '').trim())
  q?: string;

  /** Slug de catégorie. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  /** Slug d'auteur. */
  @IsOptional()
  @IsString()
  @MaxLength(180)
  author?: string;

  /** Slug de tenant (Phase 5, vitrine publique d'un espace). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenant?: string;

  @IsOptional()
  @IsIn(ACCEPTED_FORMAT_TYPES, {
    message: 'Le format demandé doit être « pdf » ou « paper ».',
  })
  format?: FormatType;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  featured?: boolean;

  /**
   * Prix plancher et plafond, exprimés dans l'unité de la devise affichée (le
   * FCFA n'a pas de subdivision). Le filtre porte sur UN format qui satisfait à
   * la fois la fourchette et, le cas échéant, le `format` demandé — sans quoi
   * une œuvre passerait le filtre « broché à moins de 5 000 » parce que sa
   * version numérique, elle, est à 3 000.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le prix minimum doit être un entier.' })
  @Min(0, { message: 'Le prix minimum ne peut pas être négatif.' })
  priceMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le prix maximum doit être un entier.' })
  @Min(0, { message: 'Le prix maximum ne peut pas être négatif.' })
  priceMax?: number;

  @IsOptional()
  @IsIn(WORKS_SORTS, {
    message: 'Le tri demandé doit être « featured » ou « newest ».',
  })
  sort: WorksSort = 'featured';

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le numéro de page doit être un entier.' })
  @Min(1, { message: 'Le numéro de page commence à 1.' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  // Plafond volontaire : sans lui, un `perPage=100000` transformerait une page
  // publique en moyen simple de saturer la base.
  @Max(48, { message: 'La taille de page ne peut pas dépasser 48 éléments.' })
  perPage: number = 12;

  /** Langue du contenu éditorial (titre, résumé…). `fr` par défaut. */
  @IsOptional()
  @IsEnum(ContentLocale)
  locale: ContentLocale = ContentLocale.fr;
}

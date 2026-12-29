import { IsOptional, IsString, MaxLength } from 'class-validator';
import { LocaleQuery } from './locale.query';

/**
 * Paramètres de la liste publique d'auteurs. Étend `LocaleQuery` plutôt que
 * d'y ajouter `tenant` directement : `/categories` partage `LocaleQuery` et
 * n'a aucune notion de tenant (catégories = taxonomie globale de la
 * plateforme, jamais scopée).
 */
export class ListAuthorsQuery extends LocaleQuery {
  /** Slug de tenant (Phase 5, vitrine publique d'un espace). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenant?: string;

  /** Recherche par nom de plume — insensible à la casse. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  /**
   * Slug de catégorie : ne garde que les auteurs ayant au moins une œuvre
   * publiée dans ce genre. Le décompte renvoyé reste celui de TOUTES leurs
   * œuvres visibles, pas celui du genre filtré — c'est le nombre de livres de
   * l'auteur, pas le nombre de ses livres dans ce rayon.
   */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;
}

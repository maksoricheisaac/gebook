import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/*
 * Coordonnées publiques du site.
 *
 * Ce sont les seuls réglages du produit destinés à être lus sans
 * authentification : le pied de page du site public les affiche. Chacun est
 * **vide par défaut**, et rien n'est affiché tant qu'un administrateur de la
 * plateforme ne l'a pas renseigné — un numéro d'exemple ou une page Facebook
 * inventée seraient une donnée fausse livrée aux lecteurs.
 *
 * Les réseaux sont stockés tels que saisis (URL complète ou identifiant) : le
 * produit ne devine pas l'adresse d'un compte à partir d'un nom.
 */

/** Longueur maximale commune. Large, parce qu'une URL de page Facebook
 * dépasse facilement 100 caractères, et bornée, parce qu'un champ de réglage
 * n'a pas à accepter un roman. */
const MAX = 300;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateSiteSettingsDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  phone?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  whatsapp?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  email?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  address?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  facebook?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  instagram?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  x?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  linkedin?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  youtube?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX)
  tiktok?: string;
}

export interface SiteSettingsResponse {
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  facebook: string;
  instagram: string;
  x: string;
  linkedin: string;
  youtube: string;
  tiktok: string;
}

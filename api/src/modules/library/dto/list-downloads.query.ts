import { Transform } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * Pagination de l'historique des téléchargements.
 *
 * Calquée sur `ListLibraryQuery`, sans filtre ni tri paramétrable : l'écran du
 * document validé n'en montre aucun, et chaque paramètre ouvert est une surface
 * de plus à défendre.
 */
export class ListDownloadsQuery {
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(50)
  perPage: number = 20;
}

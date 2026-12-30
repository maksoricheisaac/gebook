import { IsEnum, IsOptional } from 'class-validator';
import { TenantMemberRole } from '@prisma-client/enums';
import { PaginationQuery } from '@common/pagination/pagination.query';

/**
 * Pagination et filtre de rôle de l'équipe d'un espace.
 *
 * Le filtre existe pour une raison précise : les cartes « Propriétaires » et
 * « Administrateurs » de l'écran Équipe comptaient les rôles dans la liste
 * reçue. Une liste paginée ne permet plus ce calcul — il ne compterait que la
 * page courante. Les deux chiffres viennent donc du serveur, par une requête de
 * comptage par rôle (`perPage=1`, seul `meta.total` compte).
 *
 * `@IsEnum` plutôt qu'une chaîne libre : la valeur part directement dans un
 * `where` Prisma.
 */
export class ListTeamQuery extends PaginationQuery {
  @IsOptional()
  @IsEnum(TenantMemberRole, { message: 'Rôle d’équipe inconnu.' })
  role?: TenantMemberRole;
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  PaginatedResponse,
  paginationMeta,
  paginationSlice,
} from '@common/pagination/pagination.query';
import {
  AuthorStatus,
  ContentLocale,
  WorkStatus,
  WorkVisibility,
} from '@prisma-client/enums';
import {
  buildAuthorDetailSelection,
  buildAuthorSelection,
  toAuthorDetail,
  toAuthorSummary,
  type AuthorDetailResponse,
  type AuthorOptionResponse,
  type AuthorSummaryResponse,
} from './dto/catalog.response';
import type { ListAuthorsQuery } from './dto/list-authors.query';

/** Un auteur n'apparaît publiquement que s'il est actif. */
const publiclyVisible = { status: AuthorStatus.active, deletedAt: null };

/**
 * Ne comptent que les œuvres réellement publiées et strictement `public` —
 * alignée sur `WorksService#publiclyVisible` (Phase 4). Utilisée hors
 * contexte tenant, où seule l'exposition publique a un sens.
 */
const publishedPublicWorks = {
  where: {
    status: WorkStatus.published,
    visibility: WorkVisibility.public,
    deletedAt: null,
  },
};

/**
 * Depuis la vitrine du tenant lui-même (Phase 5) : compte aussi ses œuvres
 * `tenant_only`, alignée sur `WorksService#visibleWithinOwnTenant`.
 */
const publishedWorksWithinOwnTenant = {
  where: {
    status: WorkStatus.published,
    visibility: { not: WorkVisibility.private },
    deletedAt: null,
  },
};

@Injectable()
export class AuthorsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: ListAuthorsQuery,
  ): Promise<PaginatedResponse<AuthorSummaryResponse>> {
    const { locale, tenant: tenantSlug, q, category: categorySlug } = query;
    const where: Prisma.AuthorWhereInput = {
      ...publiclyVisible,
      ...(tenantSlug && { tenant: { slug: tenantSlug } }),
      ...(q && { penName: { contains: q, mode: 'insensitive' } }),
      // Le filtre par genre porte sur les œuvres RÉELLEMENT visibles, avec
      // la même condition que le décompte juste en dessous : sans elle, un
      // auteur remonterait dans « Roman » grâce à un brouillon, et sa fiche
      // s'ouvrirait sur une bibliographie vide.
      ...(categorySlug && {
        works: {
          some: {
            ...(tenantSlug
              ? publishedWorksWithinOwnTenant.where
              : publishedPublicWorks.where),
            category: { slug: categorySlug, deletedAt: null },
          },
        },
      }),
    };

    const [total, authors] = await Promise.all([
      this.prisma.author.count({ where }),
      this.prisma.author.findMany({
        where,
        select: {
          ...buildAuthorSelection(locale),
          _count: {
            select: {
              works: tenantSlug
                ? publishedWorksWithinOwnTenant
                : publishedPublicWorks,
            },
          },
        },
        orderBy: { penName: 'asc' },
        ...paginationSlice(query),
      }),
    ]);

    return {
      data: authors.map(({ _count, ...author }) =>
        toAuthorSummary(author, locale, _count.works),
      ),
      meta: paginationMeta(query.page, query.perPage, total),
    };
  }

  /*
   * Les options du filtre « Auteur » du catalogue — nom de plume et slug, rien
   * d'autre.
   *
   * Délibérément NON paginée, pour la raison qui interdit l'inverse : un filtre
   * qui ne propose qu'une partie de ses valeurs est un filtre qui ment. Celui du
   * catalogue se nourrissait de `GET /authors`, devenu paginé — il n'aurait
   * plus proposé que les 24 premiers auteurs, sans que rien ne le dise.
   *
   * Deux chaînes courtes par auteur : la réponse reste légère, et elle est mise
   * en cache côté `web`. Le jour où la plateforme comptera assez d'auteurs pour
   * qu'un menu déroulant devienne illisible, ce n'est pas la pagination qu'il
   * faudra ajouter ici mais un champ de recherche dans le filtre — `GET /authors`
   * accepte déjà `?q=`.
   */
  async listOptions(tenantSlug?: string): Promise<AuthorOptionResponse[]> {
    const authors = await this.prisma.author.findMany({
      where: {
        ...publiclyVisible,
        ...(tenantSlug && { tenant: { slug: tenantSlug } }),
      },
      select: {
        slug: true,
        penName: true,
        // Le même décompte que la liste : le filtre affiche un nombre à côté
        // de chaque nom, et deux façons de le calculer finiraient par ne plus
        // dire la même chose.
        _count: {
          select: {
            works: tenantSlug
              ? publishedWorksWithinOwnTenant
              : publishedPublicWorks,
          },
        },
      },
      orderBy: { penName: 'asc' },
    });

    return authors.map(({ _count, ...author }) => ({
      ...author,
      workCount: _count.works,
    }));
  }

  async findBySlug(
    slug: string,
    locale: ContentLocale,
  ): Promise<AuthorDetailResponse> {
    const author = await this.prisma.author.findFirst({
      where: { slug, ...publiclyVisible },
      select: {
        ...buildAuthorDetailSelection(locale),
        // Œuvres `tenant_only` incluses : la fiche d'un auteur, comme celle
        // d'une œuvre (`WorksService#visibleWithinOwnTenant`), reste
        // consultable par lien direct au-delà du seul agrégat public.
        _count: { select: { works: publishedWorksWithinOwnTenant } },
      },
    });

    if (!author) {
      throw new NotFoundException(
        "Cet auteur n'existe pas ou n'est plus référencé.",
      );
    }

    const { _count, ...rest } = author;

    return toAuthorDetail(rest, locale, _count.works);
  }
}

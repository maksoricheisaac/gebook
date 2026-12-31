import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthorsService } from './authors.service';
import { CategoriesService } from './categories.service';
import { WorksService } from './works.service';
import { ListAuthorsQuery } from './dto/list-authors.query';
import { ListWorksQuery } from './dto/list-works.query';
import { LocaleQuery } from './dto/locale.query';
import type {
  AuthorDetailResponse,
  AuthorOptionResponse,
  AuthorSummaryResponse,
  CategoryResponse,
  PaginatedResponse,
  WorkDetailResponse,
  WorkSummaryResponse,
} from './dto/catalog.response';

/*
 * Lecture publique du catalogue.
 *
 * Les URL de l'API et celles du site sont en anglais depuis le 31 décembre
 * 2026 : Next.js sert `/books/{slug}` et appelle `/works/:slug`. Les deux
 * vocabulaires restent distincts — un livre du catalogue public est une œuvre
 * côté métier — mais la langue, elle, est la même des deux côtés.
 *
 * Les trois ressources partagent un contrôleur parce qu'elles se lisent ensemble et
 * n'ont aucune logique propre à isoler. Le jour où l'écriture arrivera, elle vivra
 * dans un contrôleur d'administration distinct, avec ses guards.
 */
@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(
    private readonly works: WorksService,
    private readonly authors: AuthorsService,
    private readonly categories: CategoriesService,
  ) {}

  @Get('works')
  listWorks(
    @Query() query: ListWorksQuery,
  ): Promise<PaginatedResponse<WorkSummaryResponse>> {
    return this.works.list(query);
  }

  @Get('works/:slug')
  findWork(
    @Param('slug') slug: string,
    @Query() query: LocaleQuery,
  ): Promise<WorkDetailResponse> {
    return this.works.findBySlug(slug, query.locale);
  }

  @Get('authors')
  listAuthors(
    @Query() query: ListAuthorsQuery,
  ): Promise<PaginatedResponse<AuthorSummaryResponse>> {
    return this.authors.list(query);
  }

  /**
   * Les valeurs du filtre « Auteur » du catalogue. Route distincte de
   * `GET /authors`, et volontairement non paginée : voir
   * `AuthorsService.listOptions`.
   */
  @Get('authors/options')
  listAuthorOptions(
    @Query() query: ListAuthorsQuery,
  ): Promise<AuthorOptionResponse[]> {
    return this.authors.listOptions(query.tenant);
  }

  @Get('authors/:slug')
  findAuthor(
    @Param('slug') slug: string,
    @Query() query: LocaleQuery,
  ): Promise<AuthorDetailResponse> {
    return this.authors.findBySlug(slug, query.locale);
  }

  @Get('categories')
  listCategories(@Query() query: LocaleQuery): Promise<CategoryResponse[]> {
    return this.categories.list(query.locale);
  }
}

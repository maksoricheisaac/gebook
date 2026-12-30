import { apiFetch } from "@/src/lib/server/api";
import type { Category, Paginated, WorkFormat } from "@gebook/shared/domain/api-types";
import type { WorksSort } from "@gebook/shared/domain/catalog-shared";
export type { Category, Paginated, WorkFormat } from "@gebook/shared/domain/api-types";
export {
  authorInitials,
  FORMAT_OPTIONS,
  isFormatType,
  isWorksSort,
  SORT_OPTIONS,
  WORKS_SORTS,
  type FormatType,
  type WorksSort,
} from "@gebook/shared/domain/catalog-shared";

/*
 * Types et appels du catalogue côté serveur.
 */

export interface WorkSummary {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  shortDescription: string | null;
  coverPath: string | null;
  language: string;
  pageCount: number | null;
  publicationYear: number | null;
  featured: boolean;
  publishedAt: string | null;
  author: { id: string; slug: string; penName: string };
  tenant: { slug: string; name: string };
  category: { id: string; slug: string; name: string } | null;
  formats: WorkFormat[];
  priceFrom: string | null;
}

export interface WorkDetail extends WorkSummary {
  description: string | null;
  tableOfContents: string | null;
  isbn: string | null;
  edition: string | null;
  publicationDate: string | null;
}

export interface AuthorSummary {
  id: string;
  slug: string;
  penName: string;
  shortBiography: string | null;
  photoPath: string | null;
  country: string | null;
  city: string | null;
  workCount: number;
}

/** Une entrée du filtre « Auteur » du catalogue : de quoi remplir le menu. */
export interface AuthorOption {
  slug: string;
  penName: string;
  workCount: number;
}

export interface AuthorDetail extends AuthorSummary {
  biography: string | null;
  socialLinks: Record<string, string> | null;
}

export interface WorksFilters {
  q?: string;
  category?: string;
  author?: string;
  /** Slug de tenant (Phase 5, vitrine publique d'un espace). */
  tenant?: string;
  format?: string;
  featured?: boolean;
  /** Bornes de prix, dans l'unité de la devise affichée (le FCFA n'a pas de centime). */
  priceMin?: number;
  priceMax?: number;
  sort?: WorksSort;
  page?: number;
  perPage?: number;
}

/**
 * Le catalogue public change rarement et doit rester rapide : une minute de cache
 * évite d'interroger l'API à chaque visite sans jamais retarder une publication de
 * plus d'une minute.
 */
const CATALOG_REVALIDATE = 60;

export function fetchWorks(filters: WorksFilters = {}): Promise<Paginated<WorkSummary>> {
  return apiFetch<Paginated<WorkSummary>>("/works", {
    query: { ...filters },
    revalidate: CATALOG_REVALIDATE,
  });
}

export function fetchWork(slug: string): Promise<WorkDetail> {
  return apiFetch<WorkDetail>(`/works/${encodeURIComponent(slug)}`, {
    revalidate: CATALOG_REVALIDATE,
  });
}

export function fetchAuthors(
  filters: {
    tenant?: string;
    q?: string;
    category?: string;
    page?: number;
    perPage?: number;
  } = {},
): Promise<Paginated<AuthorSummary>> {
  return apiFetch<Paginated<AuthorSummary>>("/authors", {
    query: { ...filters },
    revalidate: CATALOG_REVALIDATE,
  });
}

/**
 * Les valeurs du filtre « Auteur » du catalogue.
 *
 * Route distincte de `/authors`, et volontairement non paginée : un filtre qui
 * ne propose qu'une partie de ses valeurs est un filtre qui ment. Deux chaînes
 * courtes par auteur, mises en cache comme le reste du catalogue.
 */
export function fetchAuthorOptions(tenant?: string): Promise<AuthorOption[]> {
  return apiFetch<AuthorOption[]>("/authors/options", {
    query: tenant ? { tenant } : undefined,
    revalidate: CATALOG_REVALIDATE,
  });
}

export function fetchAuthor(slug: string): Promise<AuthorDetail> {
  return apiFetch<AuthorDetail>(`/authors/${encodeURIComponent(slug)}`, {
    revalidate: CATALOG_REVALIDATE,
  });
}

export function fetchCategories(): Promise<Category[]> {
  return apiFetch<Category[]>("/categories", { revalidate: CATALOG_REVALIDATE });
}

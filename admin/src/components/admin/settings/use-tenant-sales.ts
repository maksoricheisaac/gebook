"use client";

import { useQuery } from "@tanstack/react-query";

import type { DateRange } from "@/src/components/admin/shell/date-range-picker";
import { adminFetch } from "@/src/lib/api/admin-api";
import type {
  Paginated,
  SalesTimeseriesPoint,
  TenantAuthorSales,
  TenantFormatSales,
  TenantWorkSales,
} from "@gebook/shared/domain/api-types";
import { buildStatisticsQuery } from "./statistics.schema";

/**
 * Les répartitions de ventes d'un espace (tâche B12b).
 *
 * Quatre routes distinctes et non un seul appel fourre-tout : « Finances »
 * n'a que faire des formats, et « Auteurs associés » que des auteurs. Chaque
 * écran demande ce qu'il montre, et React Query garde les réponses séparées.
 *
 * `enabled` : l'écran des auteurs associés est aussi servi à la plateforme,
 * qui n'a pas d'espace actif — la requête ne doit alors pas partir du tout
 * plutôt que de revenir en 403.
 *
 * `page`/`perPage` ont remplacé l'ancien `limit` : le tableau de l'écran
 * « Finances » se coupait en silence à la centième œuvre vendue. La vue
 * d'ensemble, elle, demande simplement sa première page de cinq lignes.
 */
export function useTenantWorkSales(
  range: DateRange,
  { page = 1, perPage = 20 }: { page?: number; perPage?: number } = {},
  enabled = true,
) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "tenant-sales", "works", range.from, range.to, page, perPage],
    queryFn: () =>
      adminFetch<Paginated<TenantWorkSales>>(
        `/tenant/statistics/works${query}&page=${page}&perPage=${perPage}`,
      ),
    enabled,
  });
}

export function useTenantFormatSales(range: DateRange, enabled = true) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "tenant-sales", "formats", range.from, range.to],
    queryFn: () => adminFetch<TenantFormatSales[]>(`/tenant/statistics/formats${query}`),
    enabled,
  });
}

/**
 * Ventes par auteur. `perPage` est demandé au plafond du serveur : cette
 * réponse alimente une COLONNE de la liste des auteurs, pas un tableau à elle
 * — il faut donc pouvoir retrouver chaque auteur affiché, quelle que soit la
 * page de la liste. Au-delà de cent auteurs ayant vendu sur la période, la
 * colonne afficherait « — » pour les suivants ; l'écran le signale alors.
 */
export function useTenantAuthorSales(range: DateRange, enabled = true) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "tenant-sales", "authors", range.from, range.to],
    queryFn: () =>
      adminFetch<Paginated<TenantAuthorSales>>(
        `/tenant/statistics/authors${query}&perPage=100`,
      ),
    enabled,
  });
}

/**
 * Parcourt toutes les pages d'une répartition par œuvre et rend les lignes
 * réunies. Utilisé là où une page ne suffit pas : l'export CSV, et la
 * recherche d'une œuvre précise dans le classement.
 */
export async function fetchAllWorkSales(
  fetcher: (path: string) => Promise<Paginated<TenantWorkSales>>,
  basePath: string,
  query: string,
): Promise<TenantWorkSales[]> {
  const perPage = 100;
  const rows: TenantWorkSales[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const response = await fetcher(`${basePath}${query}&page=${page}&perPage=${perPage}`);
    rows.push(...response.data);
    totalPages = response.meta.totalPages;
    page += 1;
  } while (page <= totalPages);

  return rows;
}

/**
 * Toutes les lignes de « Par œuvre », pour l'export CSV.
 *
 * Le tableau est paginé ; un export qui ne reprendrait que la page affichée
 * serait un fichier incomplet sous un nom qui promet la période entière. Les
 * pages sont donc parcourues jusqu'à la dernière, et l'export reste déclenché
 * par le bouton — `enabled: false` tant que personne ne l'a demandé.
 */
export function useTenantWorkSalesExport(range: DateRange) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "tenant-sales", "works", "export", range.from, range.to],
    enabled: false,
    queryFn: () =>
      fetchAllWorkSales(
        (path) => adminFetch<Paginated<TenantWorkSales>>(path),
        "/tenant/statistics/works",
        query,
      ),
  });
}

export function useTenantSalesTimeseries(range: DateRange, enabled = true) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "tenant-sales", "timeseries", range.from, range.to],
    queryFn: () =>
      adminFetch<SalesTimeseriesPoint[]>(`/tenant/statistics/sales-timeseries${query}`),
    enabled,
  });
}

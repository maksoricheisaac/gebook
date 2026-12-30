"use client";

import { useQuery } from "@tanstack/react-query";

import type { DateRange } from "@/src/components/admin/shell/date-range-picker";
import { buildStatisticsQuery } from "@/src/components/admin/settings/statistics.schema";
import { authorFetch } from "@/src/lib/api/author-api";
import type {
  AuthorRevenue,
  AuthorSale,
  Paginated,
  RevenueTimeseriesPoint,
  SalesTimeseriesPoint,
  TenantWorkSales,
} from "@gebook/shared/domain/api-types";

/**
 * Les chiffres de l'espace auteur.
 *
 * Toutes ces routes vivent sous `/authors/me` : l'API retrouve la fiche
 * d'auteur par `authors.user_id`, jamais par un identifiant reçu du client.
 * Un membre de l'espace qui n'a pas de fiche d'auteur reçoit un 403, et c'est
 * la seule réponse juste — il n'a pas de ventes, il n'en a pas d'autres à
 * voir.
 *
 * `/authors/me/revenue` ne prend pas de période : ce sont les totaux de
 * toujours. Les écrans qui affichent une période le disent plutôt que de
 * laisser croire à un filtre.
 */
export function useAuthorRevenue() {
  return useQuery({
    queryKey: ["admin", "author-revenue"],
    queryFn: () => authorFetch<AuthorRevenue>("/me/revenue"),
  });
}

export function useAuthorSales(page: number, perPage = 20) {
  return useQuery({
    queryKey: ["admin", "author-sales", page, perPage],
    queryFn: () =>
      authorFetch<Paginated<AuthorSale>>(`/me/sales?page=${page}&perPage=${perPage}`),
  });
}

export function useAuthorWorkSales(
  range: DateRange,
  { page = 1, perPage = 20 }: { page?: number; perPage?: number } = {},
  enabled = true,
) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "author-sales", "works", range.from, range.to, page, perPage],
    queryFn: () =>
      authorFetch<Paginated<TenantWorkSales>>(
        `/me/sales/works${query}&page=${page}&perPage=${perPage}`,
      ),
    enabled,
  });
}

export function useAuthorUnitsTimeseries(range: DateRange) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "author-sales", "units", range.from, range.to],
    queryFn: () =>
      authorFetch<SalesTimeseriesPoint[]>(`/me/sales/units-timeseries${query}`),
  });
}

export function useAuthorRevenueTimeseries(range: DateRange) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "author-sales", "revenue", range.from, range.to],
    queryFn: () => authorFetch<RevenueTimeseriesPoint[]>(`/me/sales/timeseries${query}`),
  });
}

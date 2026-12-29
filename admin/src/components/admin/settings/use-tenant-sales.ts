"use client";

import { useQuery } from "@tanstack/react-query";

import type { DateRange } from "@/src/components/admin/shell/date-range-picker";
import { adminFetch } from "@/src/lib/api/admin-api";
import type {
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
 */
export function useTenantWorkSales(range: DateRange, limit?: number, enabled = true) {
  const query = buildStatisticsQuery(range);
  const suffix = limit === undefined ? "" : `&limit=${limit}`;

  return useQuery({
    queryKey: ["admin", "tenant-sales", "works", range.from, range.to, limit ?? "all"],
    queryFn: () =>
      adminFetch<TenantWorkSales[]>(`/tenant/statistics/works${query}${suffix}`),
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

export function useTenantAuthorSales(range: DateRange, enabled = true) {
  const query = buildStatisticsQuery(range);

  return useQuery({
    queryKey: ["admin", "tenant-sales", "authors", range.from, range.to],
    queryFn: () => adminFetch<TenantAuthorSales[]>(`/tenant/statistics/authors${query}`),
    enabled,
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

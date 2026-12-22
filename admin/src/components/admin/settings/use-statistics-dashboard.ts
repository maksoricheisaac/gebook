"use client";

import { useQuery } from "@tanstack/react-query";

import type { DateRange } from "@/src/components/admin/shell/date-range-picker";
import { adminFetch } from "@/src/lib/api/admin-api";
import type { RevenueTimeseriesPoint } from "@gebook/shared/domain/api-types";
import { buildStatisticsQuery } from "./statistics.schema";

interface UseStatisticsDashboardOptions {
  range: DateRange;
  /**
   * Préfixe des deux routes : `/statistics` pour la plateforme,
   * `/tenant/statistics` pour un espace. L'API applique la portée elle-même
   * (RLS) ; le préfixe ne fait que désigner le point d'entrée.
   */
  basePath: string;
  /** Racine de la clé de cache, distincte par portée pour ne pas les mêler. */
  queryKeyRoot: readonly string[];
}

/**
 * Les deux requêtes d'un tableau de bord chiffré : le résumé de la période et
 * la série temporelle du chiffre d'affaires.
 *
 * Partagé entre le tableau de bord de la plateforme et celui d'un espace,
 * parce que les deux faisaient exactement la même chose à une racine d'URL
 * près — `buildQuery` y était recopié à l'identique. Le type du résumé reste
 * paramétré : `PlatformStatistics` et `TenantStatistics` n'ont pas les mêmes
 * champs, et les confondre masquerait une erreur de lecture.
 */
export function useStatisticsDashboard<TSummary>({
  range,
  basePath,
  queryKeyRoot,
}: UseStatisticsDashboardOptions) {
  const query = buildStatisticsQuery(range);

  const summaryQuery = useQuery({
    queryKey: [...queryKeyRoot, range.from, range.to],
    queryFn: () => adminFetch<TSummary>(`${basePath}${query}`),
  });

  const timeseriesQuery = useQuery({
    queryKey: [...queryKeyRoot, "timeseries", range.from, range.to],
    queryFn: () => adminFetch<RevenueTimeseriesPoint[]>(`${basePath}/timeseries${query}`),
  });

  return { summaryQuery, timeseriesQuery };
}

"use client";

import { Coins } from "lucide-react";

import { AdminPanel, AdminStatCard } from "@/src/components/admin/shell/admin-page";
import {
  DateRangePicker,
  rangeForPreset,
} from "@/src/components/admin/shell/date-range-picker";
import { useState } from "react";
import { useAuthorWorkSales } from "@/src/components/admin/authors/use-author-revenue";
import { useTenantWorkSales } from "@/src/components/admin/settings/use-tenant-sales";
import { EmptyState, Skeleton } from "@gebook/shared/ui/states";
import { formatPrice } from "@gebook/shared/utils/format";
import type { DateRange } from "@/src/components/admin/shell/date-range-picker";

/**
 * Onglet « Ventes » d'une œuvre.
 *
 * Aucune route n'agrège les ventes d'UNE œuvre : les deux agrégations
 * existantes (`/admin/tenant/statistics/works` et `/authors/me/sales/works`)
 * renvoient le classement de toutes les œuvres. La ligne de celle-ci y est
 * donc retrouvée côté client — une donnée réelle, filtrée, jamais recalculée.
 *
 * L'espace détermine la source : un auteur indépendant lit ses propres
 * ventes, un membre d'un espace éditeur lit celles de l'espace. Les deux
 * requêtes ne partent jamais ensemble.
 */
export function WorkSales({
  workId,
  isAuthorSpace,
}: {
  workId: string;
  isAuthorSpace: boolean;
}) {
  const [range, setRange] = useState<DateRange>(() => rangeForPreset("year"));

  const authorSales = useAuthorWorkSales(range, undefined, isAuthorSpace);
  const tenantSales = useTenantWorkSales(range, undefined, !isAuthorSpace);

  const query = isAuthorSpace ? authorSales : tenantSales;
  const row = query.data?.find((entry) => entry.workId === workId);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <DateRangePicker value={range} onChange={setRange} initialPreset="year" />
      </div>

      {query.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : !row ? (
        <AdminPanel>
          <EmptyState
            icon={Coins}
            title="Aucune vente sur la période"
            description="Élargissez la période : seules les ventes payées sont comptées."
          />
        </AdminPanel>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard
            label="Exemplaires vendus"
            value={String(row.unitsSold)}
            hint="sur la période choisie"
          />
          <AdminStatCard
            label="Ventes brutes"
            value={formatPrice(row.grossTotal)}
            hint="prix payés par les lecteurs"
          />
          <AdminStatCard
            label="Commissions"
            value={formatPrice(row.commissionTotal)}
            hint="prélevées par GeBook"
          />
          <AdminStatCard
            label={isAuthorSpace ? "Vos revenus nets" : "Revenus nets"}
            value={formatPrice(row.netTotal)}
            hint="après frais et commission"
          />
        </div>
      )}
    </div>
  );
}

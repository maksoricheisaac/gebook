import type { Metadata } from "next";

import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { TenantFinances } from "@/src/components/admin/settings/tenant-finances";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Finances",
};

/** Voir `performances/page.tsx` : la garde vit dans la coquille et dans RLS. */
export default function AdminFinancesPage() {
  return (
    <>
      <AdminPageHeader
        title="Finances"
        description="Ventes brutes, frais, commissions et revenus nets de l’espace."
      />
      <TenantFinances />
    </>
  );
}

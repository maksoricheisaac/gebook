import type { Metadata } from "next";

import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { TenantPerformance } from "@/src/components/admin/settings/tenant-performance";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Performances",
};

/**
 * « Performances commerciales » de l'espace.
 *
 * Pas de garde ici : la coquille `(dashboard)` exige déjà un accès admin, et
 * l'API refuse elle-même les répartitions à un rôle qui n'a pas le droit de
 * voir les ventes (policy RLS `sale_distributions_select`). La protection
 * frontend ne remplace jamais celle du serveur.
 */
export default function AdminPerformancePage() {
  return (
    <>
      <AdminPageHeader
        title="Performances commerciales"
        description="Ce que l’espace a vendu, dans le temps, par œuvre et par format."
      />
      <TenantPerformance />
    </>
  );
}

import type { Metadata } from "next";

import { TenantSettingsManager } from "@/src/components/admin/settings/tenant-settings-manager";
import { DangerZone } from "@/src/components/admin/shell/danger-zone";
import { requireAdminAccess } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paramètres de l’espace",
};

export default async function AdminTenantSettingsPage() {
  const { isPlatformAdmin } = await requireAdminAccess();

  return (
    <>
      <TenantSettingsManager />

      {isPlatformAdmin && (
        <div className="mt-12">
          <DangerZone />
        </div>
      )}
    </>
  );
}

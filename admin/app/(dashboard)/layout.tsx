import type { Metadata } from "next";

import { AdminShell } from "@/src/components/admin/shell/admin-shell";
import { adminSpaceKind, SPACE_LABEL } from "@/src/components/admin/shell/admin-space";
import { QueryProvider } from "@/src/components/providers/query-provider";
import { TenantProvider } from "@/src/components/providers/tenant-provider";
import { requireAdminAccess } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

/*
 * Le titre d'onglet nomme l'espace où l'on travaille.
 *
 * « Administration GeBook » pour tout le monde laissait croire à un éditeur ou
 * à un auteur qu'ils étaient dans le back-office de la plateforme — et c'est
 * le seul endroit du produit où leur espace n'était pas nommé.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { isPlatformAdmin, activeTenant } = await requireAdminAccess();
  const space =
    SPACE_LABEL[
      adminSpaceKind(
        isPlatformAdmin,
        activeTenant?.role ?? null,
        activeTenant?.tenantType ?? null,
      )
    ];

  return {
    title: { default: space, template: `%s · ${space} GeBook` },
    robots: { index: false, follow: false },
  };
}

/**
 * Coquille du back-office.
 *
 * Elle vit dans son propre groupe de routes `(admin)` : l'administration n'hérite
 * donc plus de l'en-tête marketing ni du pied de page de quatre colonnes du site
 * public. Une barre latérale sombre et pleine hauteur les remplace, avec sa
 * propre navigation et l'identité du compte connecté.
 *
 * Sur mobile la barre passe au-dessus du contenu et se réduit à une rangée
 * défilante — le back-office reste utilisable au téléphone sans devenir un menu
 * plein écran, puisqu'on y navigue en permanence entre les sections.
 */
export default async function AdminLayout({ children }: LayoutProps<"/">) {
  const { user, isPlatformAdmin, memberships, activeTenant } = await requireAdminAccess();

  return (
    <QueryProvider>
      <TenantProvider
        memberships={memberships}
        initialActiveTenantId={activeTenant?.tenantId ?? null}
      >
        <AdminShell
          user={user}
          isPlatformAdmin={isPlatformAdmin}
          space={adminSpaceKind(
            isPlatformAdmin,
            activeTenant?.role ?? null,
            activeTenant?.tenantType ?? null,
          )}
        >
          {children}
        </AdminShell>
      </TenantProvider>
    </QueryProvider>
  );
}

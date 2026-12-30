import type { Metadata } from "next";

import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { adminSpaceKind } from "@/src/components/admin/shell/admin-space";
import { WorkList } from "@/src/components/admin/works/work-list";
import { requireAdminAccess } from "@/src/lib/server/auth";
import { workListStatus } from "@/src/components/admin/works/work-list-status";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Œuvres",
};

/**
 * La liste des œuvres, pour les trois espaces.
 *
 * Une seule route : RLS ne rend à un auteur que ses propres œuvres, à un
 * éditeur que celles de son espace, et tout à l'administration. Seul
 * l'intitulé change — « Mes œuvres » n'est pas « Œuvres », et le laisser au
 * pluriel impersonnel laisserait croire à un auteur qu'il voit le catalogue
 * entier.
 */
export default async function AdminWorksPage({ searchParams }: PageProps<"/oeuvres">) {
  const { isPlatformAdmin, activeTenant } = await requireAdminAccess();
  // `?statut=en-relecture` : le tableau de bord y renvoie pour « Relire ».
  const initialStatus = workListStatus((await searchParams).statut);
  const space = adminSpaceKind(
    isPlatformAdmin,
    activeTenant?.role ?? null,
    activeTenant?.tenantType ?? null,
  );

  return (
    <>
      <AdminPageHeader
        title={space === "author" ? "Mes œuvres" : "Œuvres"}
        description={
          space === "author"
            ? "Vos ouvrages, leur statut et leur avancement. Les formats, les fichiers et les prix se gèrent dans la fiche de chaque œuvre."
            : "Créer, publier et retirer les ouvrages du catalogue. Les formats et les prix se gèrent dans la fiche de chaque œuvre."
        }
      />
      <WorkList initialStatus={initialStatus} />
    </>
  );
}

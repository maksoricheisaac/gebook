import type { Metadata } from "next";

import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { adminSpaceKind } from "@/src/components/admin/shell/admin-space";
import { AuthorManager } from "@/src/components/admin/authors/author-manager";
import { requireAdminAccess } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Auteurs",
};

/**
 * Les fiches auteur, pour la plateforme comme pour un éditeur.
 *
 * L'intitulé suit celui de la barre latérale : « Auteurs associés » côté
 * éditeur — ce sont les auteurs de SON espace, pas l'annuaire du site — et
 * « Auteurs » côté plateforme, qui les voit tous. Une page dont le titre
 * contredit l'entrée de navigation qui y mène donne à croire qu'on a changé
 * d'endroit.
 */
export default async function AdminAuthorsPage() {
  const { isPlatformAdmin, activeTenant } = await requireAdminAccess();
  const space = adminSpaceKind(
    isPlatformAdmin,
    activeTenant?.role ?? null,
    activeTenant?.tenantType ?? null,
  );

  return (
    <>
      <AdminPageHeader
        title={space === "platform" ? "Auteurs" : "Auteurs associés"}
        description={
          space === "platform"
            ? "Les fiches auteur alimentent la page publique des auteurs et la signature de chaque ouvrage."
            : "Les auteurs publiés par votre espace. Leur fiche alimente la page publique et la signature de chaque ouvrage."
        }
      />
      <AuthorManager />
    </>
  );
}

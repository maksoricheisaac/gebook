import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthorDashboard } from "@/src/components/admin/authors/author-dashboard";
import { PlatformDashboard } from "@/src/components/admin/settings/platform-dashboard";
import { TenantDashboard } from "@/src/components/admin/settings/tenant-dashboard";
import { adminSpaceKind, SPACE_LABEL } from "@/src/components/admin/shell/admin-space";
import { requireAdminAccess } from "@/src/lib/server/auth";
import { fetchAuthors, fetchCategories, fetchWorks } from "@/src/lib/server/catalog";

export const dynamic = "force-dynamic";

/*
 * « Tableau de bord » côté plateforme, « Vue d'ensemble » côté éditeur : c'est
 * l'intitulé que porte la barre latérale de chaque espace, et l'onglet ne doit
 * pas en annoncer un autre.
 *
 * Titre absolu, et non un simple intitulé : un gabarit de titre ne s'applique
 * qu'aux segments ENFANTS du layout qui le déclare. Cette page vit dans le
 * segment du layout « (dashboard) », donc elle héritait du gabarit de la
 * racine — « Vue d'ensemble · Administration GeBook » servi à une éditrice,
 * exactement le malentendu que le lot 4a avait corrigé partout ailleurs.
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
  const label = isPlatformAdmin ? "Tableau de bord" : "Vue d’ensemble";

  return { title: { absolute: `${label} · ${space} GeBook` } };
}

/** Aligné sur `TENANT_FINANCE_ROLES` côté API (policy RLS `sale_distributions_select`). */
const FINANCE_ROLES = ["owner", "admin", "finance"];

/**
 * Tableau de bord de l'administration.
 *
 * Les chiffres de catalogue (page publique telle qu'elle apparaît) restent
 * résolus ici, côté serveur : ce sont des états actuels, pas des événements
 * datés, donc ils n'ont pas besoin de React Query ni de la période
 * sélectionnée. Les ventes et le graphe, eux, se recalculent avec la période
 * — c'est `PlatformDashboard`/`TenantDashboard` (composants client) qui s'en
 * chargent, chacun sur son propre point de terminaison.
 */
export default async function AdminDashboardPage() {
  const { user, isPlatformAdmin, activeTenant } = await requireAdminAccess();

  if (!isPlatformAdmin) {
    /*
     * L'espace décide avant le rôle : un auteur indépendant est `owner` de son
     * propre espace, et le servir comme un éditeur lui montrait « Auteurs
     * associés » pour un espace où il est seul.
     */
    const space = adminSpaceKind(
      isPlatformAdmin,
      activeTenant?.role ?? null,
      activeTenant?.tenantType ?? null,
    );
    if (space === "author") {
      // « Bonjour Mireille » du document validé.
      return <AuthorDashboard firstName={user.firstName} />;
    }
    // Un membre owner/admin/finance de son tenant voit les ventes de SON
    // espace (brief §7, Tenant Dashboard) ; les autres rôles (editor,
    // marketing, viewer) n'ont rien à faire d'un tableau de chiffres qu'ils
    // n'ont pas le droit de voir — leur porte d'entrée reste Auteurs.
    if (activeTenant && FINANCE_ROLES.includes(activeTenant.role)) {
      return <TenantDashboard />;
    }
    // Les autres rôles (editor, marketing, viewer) n'ont pas accès aux
    // chiffres de ventes : leur porte d'entrée reste les auteurs de l'espace.
    redirect("/auteurs");
  }

  const [published, featured, authors, categories] = await Promise.all([
    fetchWorks({ perPage: 1 }),
    fetchWorks({ featured: true, perPage: 1 }),
    fetchAuthors(),
    fetchCategories(),
  ]);

  const emptyCategories = categories.filter(
    (category) => category.workCount === 0,
  ).length;

  return (
    <PlatformDashboard
      user={user}
      catalog={{
        publishedWorks: published.meta.total,
        featuredWorks: featured.meta.total,
        authorsCount: authors.length,
        emptyCategories,
      }}
    />
  );
}

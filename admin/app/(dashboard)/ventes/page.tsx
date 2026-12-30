import type { Metadata } from "next";

import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { AuthorRevenuePanel } from "@/src/components/admin/authors/author-revenue";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ventes et revenus",
};

/**
 * « Ventes et revenus » de l'espace auteur.
 *
 * Aucune garde de rôle ici : l'API retrouve la fiche d'auteur par
 * `authors.user_id` et refuse un compte qui n'en a pas. La protection
 * frontend ne remplace jamais celle du serveur.
 */
export default function AdminAuthorRevenuePage() {
  return (
    <>
      <AdminPageHeader
        title="Ventes et revenus"
        description="Ce que vos œuvres ont rapporté, vente par vente."
      />
      <AuthorRevenuePanel />
    </>
  );
}

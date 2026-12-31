import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SiteSettingsManager } from "@/src/components/admin/settings/site-settings-manager";
import { requireAdminAccess } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Site public",
};

/**
 * Coordonnées affichées sur le site public.
 *
 * Réservée aux administrateurs de la plateforme : ces coordonnées sont celles
 * de GeBook, pas celles d'un espace d'édition. Un responsable d'espace qui
 * atteindrait l'URL reçoit un 404 — et non un 403, qui lui apprendrait que
 * l'écran existe.
 */
export default async function AdminSiteSettingsPage() {
  const { isPlatformAdmin } = await requireAdminAccess();
  if (!isPlatformAdmin) notFound();

  return <SiteSettingsManager />;
}

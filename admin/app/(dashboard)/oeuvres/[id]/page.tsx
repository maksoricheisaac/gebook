import type { Metadata } from "next";
import { WorkDetail } from "@/src/components/admin/works/work-detail";
import { requireAdminAccess } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Œuvre",
};

/**
 * `isPlatformAdmin` est résolu ici et non dans le composant : le contexte
 * client ne porte que l'espace actif et le rôle qu'on y tient. Sans lui, un
 * administrateur de la plateforme passait pour un éditeur, et le panneau de
 * décision de relecture n'avait aucun moyen de savoir à qui il s'adressait.
 */
export default async function AdminWorkDetailPage(props: PageProps<"/oeuvres/[id]">) {
  const { id } = await props.params;
  const { isPlatformAdmin } = await requireAdminAccess();

  return <WorkDetail workId={id} isPlatformAdmin={isPlatformAdmin} />;
}

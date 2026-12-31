import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { SettingsTabs } from "@/src/components/admin/settings/settings-tabs";
import { requireAdminAccess } from "@/src/lib/server/auth";

/**
 * Coquille des paramètres.
 *
 * Un seul en-tête et une seule barre d'onglets pour toutes les sections :
 * l'espace, le profil, la sécurité, et — pour les administrateurs de la
 * plateforme seulement — les coordonnées du site public. Chacune garde sa
 * propre route, donc son propre chargement côté serveur, mais l'utilisateur
 * voit un seul écran.
 */
export default async function AdminSettingsLayout({
  children,
}: LayoutProps<"/parametres">) {
  const { isPlatformAdmin } = await requireAdminAccess();

  return (
    <>
      <AdminPageHeader
        title="Paramètres"
        description="Votre espace, votre compte et la sécurité de votre accès."
      />
      <SettingsTabs isPlatformAdmin={isPlatformAdmin} />
      {children}
    </>
  );
}

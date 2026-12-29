import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { SettingsTabs } from "@/src/components/admin/settings/settings-tabs";

/**
 * Coquille des paramètres.
 *
 * Un seul en-tête et une seule barre d'onglets pour les trois sections :
 * l'espace, le profil et la sécurité. Chacune garde sa propre route, donc son
 * propre chargement côté serveur, mais l'utilisateur voit un seul écran.
 */
export default function AdminSettingsLayout({ children }: LayoutProps<"/parametres">) {
  return (
    <>
      <AdminPageHeader
        title="Paramètres"
        description="Votre espace, votre compte et la sécurité de votre accès."
      />
      <SettingsTabs />
      {children}
    </>
  );
}

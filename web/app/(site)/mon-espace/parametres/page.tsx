import type { Metadata } from "next";
import { LogOut } from "lucide-react";

import { AccountShell } from "@/src/components/account/account-shell";
import { PasswordForm } from "@/src/components/account/password-form";
import { QueryProvider } from "@/src/components/providers/query-provider";
import { TwoFactorManager } from "@/src/components/account/two-factor-manager";
import { Button } from "@gebook/shared/ui/button";
import { Panel } from "@gebook/shared/ui/panel";
import { logoutAction } from "@/src/lib/actions/auth-actions";
import { requireUser } from "@/src/lib/server/auth";
import { getTwoFactorStatus } from "@/src/lib/server/two-factor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paramètres du compte",
  robots: { index: false, follow: false },
};

/**
 * « Paramètres » du document validé — la moitié « sécurité » de l'ancienne page
 * `/mon-espace/securite`, qui portait les deux.
 *
 * Ouverte à tout compte connecté, sans condition de rôle : la double
 * authentification est facultative pour un lecteur comme pour un auteur
 * (brief §2.4), mais elle doit leur être proposée — une protection réservée aux
 * administrateurs ne protégerait que les comptes qui ne détiennent pas les
 * bibliothèques et les commandes des autres.
 *
 * La colonne « Notifications » du document — trois réglages d'abonnement aux
 * e-mails — n'est pas construite : aucun module de notifications n'existe côté
 * API (tâche B3), et des interrupteurs qui ne s'enregistrent nulle part
 * laisseraient croire à un choix. Voir `docs/REFONTE_DESIGN_VALIDE.md` §4.
 *
 * `QueryProvider` est monté ici et non dans le layout `(site)` : c'est la seule
 * page de l'espace public qui interroge l'API depuis le navigateur, et le reste
 * du site se rend entièrement côté serveur.
 */
export default async function AccountSettingsPage() {
  const [user, status] = await Promise.all([
    requireUser("/mon-espace/parametres"),
    getTwoFactorStatus(),
  ]);

  return (
    <AccountShell
      user={user}
      title="Paramètres"
      description="Votre mot de passe, votre second facteur et votre session."
    >
      <div className="space-y-8">
        <Panel title="Mot de passe">
          <PasswordForm />
        </Panel>

        <QueryProvider>
          {/* Voir le commentaire équivalent dans `(securite)/admin/securite` :
              l'état local (QR Code, codes affichés) ne doit pas survivre à un
              changement de compte dans le même onglet. */}
          <TwoFactorManager key={user.id} status={status} />
        </QueryProvider>

        <Panel title="Session">
          <p className="text-muted-foreground text-sm text-pretty">
            Vous êtes connecté sur cet appareil. Se déconnecter ferme cette session
            seulement ; les autres appareils restent connectés jusqu’à leur propre
            déconnexion ou un changement de mot de passe.
          </p>
          <form action={logoutAction} className="mt-4">
            <Button type="submit" variant="outline">
              <LogOut aria-hidden />
              Se déconnecter
            </Button>
          </form>
        </Panel>
      </div>
    </AccountShell>
  );
}

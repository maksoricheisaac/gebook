import type { Metadata } from "next";

import { AccountShell } from "@/src/components/account/account-shell";
import { QueryProvider } from "@/src/components/providers/query-provider";
import { TwoFactorManager } from "@/src/components/admin/settings/two-factor-manager";
import { requireUser } from "@/src/lib/server/auth";
import { getTwoFactorStatus } from "@/src/lib/server/two-factor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sécurité du compte",
  robots: { index: false, follow: false },
};

/**
 * Section « Sécurité du compte » de l'espace lecteur.
 *
 * Ouverte à tout compte connecté, sans condition de rôle : la double
 * authentification est facultative pour un lecteur comme pour un auteur
 * (brief §2.4), mais elle doit leur être proposée — une protection réservée aux
 * administrateurs ne protégerait que les comptes qui ne détiennent pas les
 * bibliothèques et les commandes des autres.
 *
 * `QueryProvider` est monté ici et non dans le layout `(site)` : c'est la seule
 * page de l'espace public qui interroge l'API depuis le navigateur, et le reste
 * du site se rend entièrement côté serveur.
 */
export default async function AccountSecurityPage() {
  const [user, status] = await Promise.all([
    requireUser("/mon-espace/securite"),
    getTwoFactorStatus(),
  ]);

  return (
    <AccountShell
      user={user}
      title="Sécurité du compte"
      description="Renforcez l’accès à votre compte avec un second facteur, en plus de votre mot de passe."
    >
      <QueryProvider>
        {/* Voir le commentaire équivalent dans `(securite)/admin/securite` :
            l'état local (QR Code, codes affichés) ne doit pas survivre à un
            changement de compte dans le même onglet. */}
        <TwoFactorManager key={user.id} status={status} />
      </QueryProvider>
    </AccountShell>
  );
}

import type { Metadata } from "next";

import { AccountShell } from "@/src/components/account/account-shell";
import { ProfileForm } from "@/src/components/account/profile-form";
import { Panel } from "@gebook/shared/ui/panel";
import { Badge } from "@gebook/shared/ui/badge";
import { requireUser } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mon profil",
  robots: { index: false, follow: false },
};

/**
 * « Mon profil » du document validé — la moitié « identité » de l'ancienne page
 * `/my-account/security`, qui mélangeait les informations personnelles et la
 * sécurité du compte.
 *
 * Le document place à droite un encart « Adresse e-mail » avec sa pastille
 * « Vérifiée ». L'état de vérification est réel : `AuthService` exige un
 * `emailVerifiedAt` pour se connecter, donc toute personne qui voit cette page
 * a bien une adresse vérifiée. Le dire est exact ; le promettre pour une
 * adresse *future* ne le serait pas, d'où la note du formulaire.
 */
export default async function AccountProfilePage() {
  const user = await requireUser("/my-account/profile");

  return (
    <AccountShell
      user={user}
      title="Mon profil"
      description="Les informations que GeBook utilise pour vous identifier et vous écrire."
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] lg:gap-10">
        <Panel title="Informations personnelles" className="min-w-0">
          <ProfileForm user={user} />
        </Panel>

        <aside className="min-w-0 space-y-6">
          <Panel title="Adresse e-mail">
            <p className="text-secondary text-sm break-all">{user.email}</p>
            <div className="mt-3">
              <Badge variant="success">Vérifiée</Badge>
            </div>
            <p className="type-meta mt-3 text-pretty">
              La connexion à GeBook exige une adresse vérifiée : un code à six chiffres
              vous y est envoyé à chaque ouverture de session.
            </p>
          </Panel>

          <Panel title="Rôles">
            <ul className="flex flex-wrap gap-2">
              {user.roles.map((role) => (
                <li key={role}>
                  <Badge variant="tag">{ROLE_LABELS[role] ?? role}</Badge>
                </li>
              ))}
            </ul>
            <p className="type-meta mt-3 text-pretty">
              Un rôle ne se modifie pas depuis cette page : il est accordé par
              l’administration ou par l’ouverture d’un espace.
            </p>
          </Panel>
        </aside>
      </div>
    </AccountShell>
  );
}

/** Les rôles tels que l'API les nomme (`roles.name`), en français. */
const ROLE_LABELS: Record<string, string> = {
  reader: "Lecture",
  author: "Auteur",
  admin: "Administration",
};

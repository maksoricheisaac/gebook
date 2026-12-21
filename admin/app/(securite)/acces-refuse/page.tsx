import type { Metadata } from "next";
import { ShieldX } from "lucide-react";

import { LogoutButton } from "@/src/components/auth/logout-button";
import { getCurrentUser } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Accès refusé",
  robots: { index: false, follow: false },
};

/**
 * Compte authentifié, mais sans aucun droit d'administration.
 *
 * Le site public renvoyait ce cas vers `/mon-espace` ; cette route n'existe pas
 * ici, et une redirection muette vers un autre domaine laisserait la personne
 * sans explication. On lui dit donc ce qui se passe, et on lui donne la seule
 * action utile : fermer cette session et repartir.
 *
 * Cette page ne protège rien — elle explique. Le refus réel est prononcé par
 * l'API NestJS, qui rejette chaque appel de ce compte aux routes
 * d'administration, que cette page s'affiche ou non.
 */
export default async function AccessDeniedPage() {
  const user = await getCurrentUser();

  return (
    <div className="mx-auto max-w-xl py-10 text-center">
      <ShieldX aria-hidden className="text-muted-foreground mx-auto mb-5 size-12" />

      <h1 className="text-secondary mb-3 text-2xl font-semibold">
        Vous n&apos;avez pas accès à l&apos;administration
      </h1>

      <p className="text-muted-foreground mb-2 leading-relaxed">
        {user
          ? `Le compte ${user.email} est bien authentifié, mais il n'est rattaché à aucun espace et ne porte pas le rôle d'administrateur de la plateforme.`
          : "Aucune session active n'a été trouvée."}
      </p>

      <p className="text-muted-foreground mb-8 leading-relaxed">
        Si vous pensez qu&apos;il s&apos;agit d&apos;une erreur, demandez à un
        administrateur de vous inviter depuis la page Équipe.
      </p>

      <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
        <LogoutButton />
        <a
          href="https://gebook.org"
          className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
        >
          Retour sur gebook.org
        </a>
      </div>
    </div>
  );
}

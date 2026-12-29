import type { Metadata } from "next";

import { NotFoundScreen } from "@/src/components/layout/error-screens";
import { SiteChrome } from "@/src/components/layout/site-chrome";

export const metadata: Metadata = {
  title: "Page introuvable",
};

/**
 * 404 de la racine : toute URL que l'application ne connaît pas.
 *
 * Elle porte le chrome public explicitement, parce qu'une URL inconnue n'entre
 * dans aucun groupe de routes — ce fichier est rendu directement sous la
 * disposition racine, qui n'a ni en-tête ni pied de page. Le document validé
 * montre l'écran avec l'un et l'autre.
 *
 * Un `notFound()` levé dans le site public passe, lui, par
 * `app/(site)/not-found.tsx`, qui hérite déjà du chrome.
 */
export default function NotFound() {
  return (
    <SiteChrome>
      <NotFoundScreen />
    </SiteChrome>
  );
}

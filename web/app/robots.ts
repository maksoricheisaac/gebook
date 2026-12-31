import type { MetadataRoute } from "next";

import { siteUrl } from "@/src/lib/shared/site-url";

/**
 * `robots.txt`.
 *
 * Le site n'avait aucun fichier : un robot y entrait partout, y compris dans
 * le tunnel d'achat et l'espace personnel. Deux raisons de l'écrire, et aucune
 * n'est le référencement :
 *
 *  - une page derrière une session ne rend qu'une redirection vers `/login` à
 *    un visiteur anonyme ; indexée, elle devient un résultat de recherche qui
 *    ne mène nulle part ;
 *  - `/payment/<numéro>` et `/my-payments/...` portent un identifiant de
 *    commande dans l'URL. Rien ne doit en pousser une seule vers un index.
 *
 * `Disallow` n'est pas une protection — c'est une consigne qu'un robot
 * malveillant ignore. La protection reste côté serveur : `requireUser()` sur
 * chaque page privée, et RLS côté API.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        // Relais BFF : jamais une page, toujours du JSON ou un fichier privé.
        "/api/",
        // Tunnel d'achat et espace personnel.
        "/cart",
        "/payment/",
        "/library",
        "/my-account",
        "/my-downloads",
        "/my-orders",
        "/my-payments",
        // Espaces de travail auteur et éditeur.
        "/author/",
        "/create-workspace",
        // Authentification : rien à indexer, et des jetons dans les URL.
        "/login",
        "/register",
        "/forgot-password",
        "/password/",
        "/verify-email",
        // Outils internes.
        "/design-system",
        "/initial-setup",
      ],
    },
    sitemap: siteUrl("/sitemap.xml"),
  };
}

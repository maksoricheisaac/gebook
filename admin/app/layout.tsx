import "@fontsource-variable/plus-jakarta-sans/wght-italic.css";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource-variable/geist/wght.css";
import type { Metadata, Viewport } from "next";

import "./globals.css";

/*
 * Racine du back-office — application Next.js distincte du site public.
 *
 * Elle ne porte **aucun** contrôle d'accès : la page de connexion doit rester
 * atteignable sans session. La protection vit dans `(dashboard)/layout.tsx`,
 * qui appelle `requireAdminAccess()`, et surtout dans l'API NestJS
 * (`AuthGuard` + `RolesGuard`), seule autorité sur les droits.
 *
 * Plus Jakarta Sans est auto-hébergée, comme sur le site public : aucun appel à
 * Google, ni au build ni depuis le navigateur. Geist reste chargée ici, et ici
 * seulement, pour les tableaux de données (`.data-table-type`).
 */

export const metadata: Metadata = {
  title: {
    default: "Administration GeBook",
    template: "%s · Administration GeBook",
  },
  description: "Back-office de la plateforme GeBook.",
  applicationName: "Administration GeBook",
  /*
   * Un back-office n'a rien à faire dans un index. La consigne est répétée en
   * en-tête HTTP `X-Robots-Tag` dans `next.config.ts`, qui couvre aussi les
   * réponses non HTML (fichiers exportés, relais API).
   */
  robots: { index: false, follow: false },
};

/*
 * `themeColor` aligne la barre d'adresse mobile sur ce qu'elle touche : la
 * barre supérieure du back-office, qui est en `bg-card` — le blanc de
 * `--paper-000`. L'ancienne valeur `#fafaf8` datait de la palette d'avant la
 * refonte et ne correspondait plus à aucun jeton.
 */
export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full">
      <body className="flex min-h-full flex-col">
        <a href="#contenu" className="skip-link">
          Aller au contenu principal
        </a>
        {children}
      </body>
    </html>
  );
}

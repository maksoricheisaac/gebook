import "@fontsource-variable/plus-jakarta-sans/wght-italic.css";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource-variable/geist/wght.css";
import type { Metadata, Viewport } from "next";
import "./globals.css";

import { CartProvider } from "@/src/components/providers/cart-provider";
import { SITE_BASE_URL } from "@/src/lib/shared/site-url";

/*
 * Plus Jakarta Sans variable porte les titres ET l'interface : une seule
 * famille, de 400 à 800. Elle est auto-hébergée via `@fontsource-variable`
 * plutôt qu'appelée par `next/font/google` : aucun appel à Google, ni au build
 * (reproductible hors-ligne et en CI isolée) ni depuis le navigateur du
 * visiteur, tout en conservant les sous-ensembles `latin` et `latin-ext`
 * (`unicode-range`).
 *
 * Être variable n'est pas un confort ici : l'échelle typographique demande 400,
 * 500, 600, 700 et 800 sur une même page. Cinq fichiers statiques feraient cinq
 * téléchargements là où l'axe `wght` n'en fait qu'un.
 *
 * Geist ne subsiste que pour les tableaux de données du back-office
 * (`.data-table-type`), où ses chiffres en colonne restent plus lisibles. Son
 * italique n'est plus chargée : un tableau de montants n'en a aucun usage,
 * et c'était un fichier téléchargé pour rien.
 */

export const metadata: Metadata = {
  /*
   * Base de toute URL absolue produite par les métadonnées : image Open Graph,
   * lien canonique, plan du site. Elle valait `https://gebook.com` en dur, ce
   * qui annonçait le domaine d'une installation depuis toutes les autres.
   */
  metadataBase: new URL(SITE_BASE_URL),
  title: {
    default: "GeBook — La plateforme numérique des éditeurs et auteurs africains",
    template: "%s · GeBook",
  },
  description:
    "Découvrez, lisez et achetez des œuvres africaines en numérique et en papier. GeBook réunit éditeurs, collectifs et auteurs indépendants sur une seule plateforme d'édition et de vente.",
  applicationName: "GeBook",
  keywords: [
    "livres africains",
    "édition congolaise",
    "librairie numérique",
    "auto-édition",
  ],
  openGraph: {
    type: "website",
    siteName: "GeBook",
    locale: "fr_FR",
    title: "GeBook — La plateforme numérique des éditeurs et auteurs africains",
    description:
      "Découvrez, lisez et achetez des œuvres africaines en numérique et en papier.",
  },
  twitter: {
    card: "summary_large_image",
    title: "GeBook — La plateforme numérique des éditeurs et auteurs africains",
    description:
      "Découvrez, lisez et achetez des œuvres africaines en numérique et en papier.",
  },
};

/*
 * `themeColor` aligne la barre d'adresse mobile sur le fond du site — le blanc
 * de la palette validée, qui est aussi le fond principal des pages publiques.
 * `maximumScale` n'est volontairement pas restreint : bloquer le zoom est une
 * faute d'accessibilité.
 */
export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
};

/*
 * Armement du mouvement, avant le premier rendu.
 *
 * Ce script pose `data-motion="on"` sur `<html>` uniquement si le visiteur n'a
 * pas demandé un mouvement réduit. C'est cet attribut, et lui seul, qui autorise
 * `globals.css` à masquer les blocs en attente de révélation.
 *
 * Il est synchrone et inline pour une raison : posé plus tard, l'attribut
 * arriverait après la première peinture et le contenu clignoterait. Absent — JS
 * coupé, bundle en échec, mouvement réduit — rien n'est masqué et la page reste
 * entièrement lisible.
 */
const MOTION_BOOTSTRAP = `try{if(!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.dataset.motion="on"}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className="h-full"
      /* `data-motion` est posé par le script ci-dessus AVANT l'hydratation :
         React voit donc un attribut qu'il n'a pas rendu. La suppression ne porte
         que sur les attributs de cette balise, jamais sur le contenu de la page. */
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: MOTION_BOOTSTRAP }} />
      </head>
      <body className="flex min-h-full flex-col">
        <a href="#contenu" className="skip-link">
          Aller au contenu principal
        </a>
        {/*
         * Le panier est monté ici, et non dans la coquille du site public :
         * le tunnel d'achat traverse les groupes de routes. L'identification
         * (étape 2) vit dans `(auth)`, et son récapitulatif de commande se lit
         * dans le même panier que l'étape 1.
         */}
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}

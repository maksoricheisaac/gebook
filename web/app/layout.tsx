import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource-variable/geist/wght-italic.css";
import "@fontsource-variable/geist/wght.css";
import type { Metadata, Viewport } from "next";
import "./globals.css";

import { CartProvider } from "@/src/components/providers/cart-provider";

/*
 * Le couple typographique validé — Instrument Serif pour les titres, Geist pour
 * l'interface (« option A » du document de maquettes) — est auto-hébergé via
 * `@fontsource/*` plutôt que par `next/font/google` : aucun appel à Google, ni
 * au build (reproductible hors-ligne et en CI isolée) ni depuis le navigateur
 * du visiteur, tout en conservant les sous-ensembles `latin` et `latin-ext`
 * (`unicode-range`).
 *
 * Instrument Serif n'existe qu'en une graisse : c'est voulu. Les maquettes ne
 * lui demandent jamais de gras, et le faux-gras du navigateur dénaturerait son
 * dessin. Les titres qui doivent peser davantage prennent une taille
 * supérieure, pas une graisse.
 */

export const metadata: Metadata = {
  metadataBase: new URL("https://gebook.com"),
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

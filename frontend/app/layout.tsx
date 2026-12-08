import "@fontsource-variable/fraunces/full-italic.css";
import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/instrument-sans/index.css";
import "@fontsource-variable/instrument-sans/wght-italic.css";
import type { Metadata, Viewport } from "next";
import "./globals.css";

/*
 * Le couple typographique de GeBook, auto-hébergé via `@fontsource-variable/*`
 * plutôt que `next/font/google` : aucun appel à Google ni au build (reproductible
 * hors-ligne / en CI isolée) ni depuis le navigateur du visiteur, tout en
 * conservant les sous-ensembles `latin` et `latin-ext` (`unicode-range`) et
 * tous les axes variables de Fraunces (`opsz`, `SOFT`, `WONK`) exploités par
 * `font-variation-settings` dans `globals.css`.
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
 * `themeColor` habille la barre d'adresse mobile avec l'ivoire du site plutôt
 * qu'avec le blanc par défaut du navigateur. `maximumScale` n'est volontairement
 * pas restreint : bloquer le zoom est une faute d'accessibilité.
 */
export const viewport: Viewport = {
  themeColor: "#fdfcf9",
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
        {children}
      </body>
    </html>
  );
}

/**
 * Liens de navigation, partagés entre `SiteHeader` et `MainNav`.
 *
 * Sortis des composants : `SiteHeader` importe `MainNav`, qui est un composant
 * client. Si `MainNav` avait importé cette constante depuis `site-header.tsx`,
 * l'import circulaire aurait rendu tout ce que `SiteHeader` importe — y compris
 * `next/headers` via `lib/server/auth.ts` — atteignable depuis son bundle
 * client.
 */

export interface NavItem {
  href: string;
  label: string;
  /** Description courte, affichée dans le menu mobile. */
  hint?: string;
}

/**
 * Navigation principale : Livres, Genres, Auteurs, Publier.
 *
 * « Accueil » n'y figure pas — le logo y ramène déjà, et l'entrée consommerait
 * une place dans une barre qui en a peu. « À propos » descend au pied de page
 * pour laisser entrer « Genres », qui est une porte du catalogue là où « À
 * propos » est une page de fin de parcours.
 *
 * « Contact » et « Éditeurs » vivent au pied de page : le premier est une page
 * de recours, le second un répertoire qu'on atteint depuis « Publier ».
 */
export const MAIN_NAVIGATION: NavItem[] = [
  { href: "/books", label: "Livres", hint: "Toutes les œuvres publiées" },
  { href: "/genres", label: "Genres", hint: "Parcourir par genre" },
  { href: "/authors", label: "Auteurs", hint: "Les voix de GeBook" },
  { href: "/publish", label: "Publier", hint: "Auteurs et maisons d'édition" },
];

/** Espace personnel du lecteur connecté. */
export const READER_NAVIGATION: NavItem[] = [
  { href: "/my-account", label: "Mon espace" },
  { href: "/my-orders", label: "Mes commandes" },
];

/**
 * Vrai si `pathname` se trouve dans la section `href`.
 *
 * Utilisé pour marquer le lien courant. La comparaison tient compte des
 * sous-pages (`/books/mon-titre` allume bien « Catalogue ») sans qu'un préfixe
 * commun ne déborde : `/author` ne doit pas allumer `/authors`.
 */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

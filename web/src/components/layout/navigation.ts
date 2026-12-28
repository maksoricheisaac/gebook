/**
 * Liens de navigation, partagés entre `SiteHeader`, `MobileMenu` et `SiteFooter`.
 *
 * Sortis des composants : `SiteHeader` importe `MobileMenu`, donc si `MobileMenu`
 * avait importé cette constante depuis `site-header.tsx`, l'import circulaire
 * aurait rendu tout ce que `SiteHeader` importe — y compris `next/headers` via
 * `lib/auth.ts` — atteignable depuis le bundle client de `MobileMenu`.
 */

export interface NavItem {
  href: string;
  label: string;
  /** Description courte, affichée dans le menu mobile. */
  hint?: string;
}

/**
 * Navigation principale : les quatre entrées des maquettes validées, dans leur
 * ordre — « Livres, Auteurs, Publier, À propos ».
 *
 * Trois changements par rapport à la version précédente, tous dictés par le
 * document :
 *
 *   - « Accueil » disparaît : le logo y ramène déjà, sur chacune des 102
 *     maquettes, et l'entrée consommait une place dans une barre qui en a peu ;
 *   - « Catalogue » devient « Livres », le mot employé partout ailleurs dans le
 *     produit (« Tous les livres », « Parcourir les livres ») ;
 *   - « Publier » entre dans la barre, parce que l'apport d'œuvres est l'un des
 *     deux parcours que la plateforme doit ouvrir.
 *
 * « Contact » rejoint le pied de page, sous « Aide », là où le document le
 * range. « Espaces » quitte la barre principale : le répertoire des maisons
 * d'édition n'y figure pas, et il reste atteignable depuis « Publier » et le
 * pied de page.
 */
export const MAIN_NAVIGATION: NavItem[] = [
  { href: "/livres", label: "Livres", hint: "Toutes les œuvres publiées" },
  { href: "/auteurs", label: "Auteurs", hint: "Les voix de GeBook" },
  { href: "/publier", label: "Publier", hint: "Auteurs et maisons d'édition" },
  { href: "/a-propos", label: "À propos", hint: "Notre mission" },
];

/** Espace personnel du lecteur connecté. */
export const READER_NAVIGATION: NavItem[] = [
  { href: "/mon-espace", label: "Mon espace" },
  { href: "/mes-commandes", label: "Mes commandes" },
];

/**
 * Vrai si `pathname` se trouve dans la section `href`.
 *
 * Utilisé pour marquer le lien courant. La comparaison tient compte des
 * sous-pages (`/livres/mon-titre` allume bien « Catalogue ») sans qu'un préfixe
 * commun ne déborde : `/auteur` ne doit pas allumer `/auteurs`.
 */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

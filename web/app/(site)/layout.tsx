import { SiteChrome } from "@/src/components/layout/site-chrome";

/**
 * Coquille du site public et de l'espace lecteur.
 *
 * Isolée dans un groupe de routes `(site)` pour que l'administration puisse
 * avoir la sienne. Avant, l'en-tête marketing et son pied de page de quatre
 * colonnes s'affichaient aussi au-dessus des tableaux du back-office : deux
 * usages très différents habillés du même chrome.
 *
 * L'arbre lui-même vit dans `SiteChrome`, que la page 404 de la racine
 * réutilise : une URL inconnue n'entre dans aucun groupe de routes.
 */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return <SiteChrome>{children}</SiteChrome>;
}

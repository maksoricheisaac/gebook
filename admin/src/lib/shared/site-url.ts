/**
 * Origine publique du site, symétrique de `ADMIN_BASE_URL` côté `web/`.
 *
 * Depuis la séparation du back-office, le site et l'administration sont deux
 * applications sur deux domaines : un lien `/` depuis ici reste dans le
 * back-office et ne ramène personne à la librairie. Le document validé place
 * pourtant « Retour à la librairie » et « Découvrir des livres » en tête de
 * chaque écran des espaces éditeur et auteur.
 *
 * Figée dans le bundle au build par Next.js, comme toute variable
 * `NEXT_PUBLIC_*` : `docker-compose.yml` la dérive de `FRONTEND_DOMAIN`, la
 * même variable qui porte la règle de routage Traefik du site.
 *
 * Valeur de repli `http://localhost:3000` : le port de `pnpm --filter web run
 * dev`. Elle n'a de sens qu'en développement, et c'est voulu — une image de
 * production est construite par `docker-compose`, qui fournit toujours la
 * vraie valeur.
 */
export const SITE_BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Lien absolu vers une page du site public. `path` commence par `/`. */
export function siteUrl(path = "/"): string {
  return `${SITE_BASE_URL.replace(/\/$/, "")}${path === "/" ? "" : path}`;
}

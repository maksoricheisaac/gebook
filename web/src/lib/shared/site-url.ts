/**
 * Origine publique du site, symétrique de `SITE_BASE_URL` côté `admin/`.
 *
 * Le `metadataBase` de `app/layout.tsx` portait `https://gebook.com` en dur,
 * ce qui faisait pointer toute URL absolue — image Open Graph, lien canonique,
 * plan du site, `robots.txt` — vers un domaine qui n'est pas forcément celui
 * de l'installation. Une plateforme qu'un éditeur peut déployer chez lui ne
 * peut pas annoncer le domaine d'une autre.
 *
 * Figée dans le bundle au build par Next.js, comme toute variable
 * `NEXT_PUBLIC_*` : `docker-compose.yml` la dérive de `FRONTEND_DOMAIN`, la
 * même variable qui porte la règle de routage Traefik du site.
 *
 * Valeur de repli `http://localhost:3000` : le port de `pnpm --filter web run
 * dev`. Elle n'a de sens qu'en développement, et c'est voulu — une image de
 * production est construite par `docker-compose`, qui fournit la vraie valeur.
 */
export const SITE_BASE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

/** Lien absolu vers une page du site. `path` commence par `/`. */
export function siteUrl(path = "/"): string {
  return `${SITE_BASE_URL}${path === "/" ? "" : path}`;
}

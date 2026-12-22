/**
 * Origine publique du back-office, désormais servi par une autre application
 * sur un autre domaine (`admin.gebook.org`).
 *
 * Figée dans le bundle au build par Next.js, comme toute variable
 * `NEXT_PUBLIC_*` : `docker-compose.yml` la dérive de `ADMIN_DOMAIN`, la même
 * variable qui porte la règle de routage Traefik — il n'y a donc qu'un seul
 * endroit où déclarer le domaine du back-office.
 *
 * Valeur de repli `http://localhost:3002` : le port de `pnpm --filter admin
 * run dev`. Elle n'a de sens qu'en développement, et c'est voulu — une image
 * de production est construite par `docker-compose`, qui fournit toujours la
 * vraie valeur.
 */
export const ADMIN_BASE_URL =
  process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3002";

/** Lien absolu vers une page du back-office. `path` commence par `/`. */
export function adminUrl(path = "/"): string {
  return `${ADMIN_BASE_URL.replace(/\/$/, "")}${path === "/" ? "" : path}`;
}

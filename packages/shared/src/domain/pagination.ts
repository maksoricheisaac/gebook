/**
 * Pagination — la logique, pas le rendu.
 *
 * `web/` et `admin/` portaient chacun leur copie de `condense()`, au mot près,
 * avec un commentaire qui renvoyait de l'une à l'autre. Deux copies d'une même
 * règle finissent toujours par diverger : celle du back-office avait déjà perdu
 * la condensation des grands catalogues.
 *
 * Le rendu, lui, reste propre à chaque application : le site pagine par liens
 * (chaque page a son adresse, donc elle se partage et s'indexe), le back-office
 * par boutons (la page courante y est un état client).
 */

/** Un élément de la barre : un numéro de page, ou une ellipse. */
export type PageEntry = number | "gap";

/**
 * Réduit `1…n` à une suite lisible autour de la page courante.
 *
 * Toutes les pages tant qu'il y en a sept ou moins ; au-delà, la première, la
 * dernière, la page courante et ses deux voisines, séparées par des ellipses.
 * Sans cela, deux cents ouvrages font déborder la barre hors de l'écran au
 * téléphone.
 */
export function condensePages(page: number, totalPages: number): PageEntry[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages, page]);
  if (page - 1 > 1) pages.add(page - 1);
  if (page + 1 < totalPages) pages.add(page + 1);

  const sorted = [...pages].sort((a, b) => a - b);
  const result: PageEntry[] = [];

  for (const [index, value] of sorted.entries()) {
    const previous = sorted[index - 1];
    if (previous !== undefined && value - previous > 1) {
      result.push("gap");
    }
    result.push(value);
  }

  return result;
}

/** Rang du premier et du dernier élément de la page courante, à partir de 1. */
export interface PageRange {
  from: number;
  to: number;
  total: number;
}

export function pageRange(page: number, perPage: number, total: number): PageRange {
  if (total <= 0 || perPage <= 0) {
    return { from: 0, to: 0, total: Math.max(0, total) };
  }

  const from = (Math.max(1, page) - 1) * perPage + 1;

  return {
    from: Math.min(from, total),
    // La dernière page est presque toujours incomplète : borner au total évite
    // d'annoncer « 21 à 30 sur 24 ».
    to: Math.min(from + perPage - 1, total),
    total,
  };
}

/**
 * « Livres 1 à 12 sur 24 » — la ligne de repère du document validé.
 *
 * `noun` se donne au singulier (« Livre », « Commande »…) : la fonction
 * accorde. Elle dit aussi le cas d'un seul élément sans le faire passer pour
 * une plage (« 1 livre »), et celui d'une liste vide.
 */
export function pageRangeLabel(
  range: PageRange,
  noun: string,
  { feminine = false }: { feminine?: boolean } = {},
): string {
  const plural = `${noun}s`;
  const none = feminine ? "Aucune" : "Aucun";

  if (range.total === 0) return `${none} ${noun.toLowerCase()}`;
  if (range.total === 1) return `1 ${noun.toLowerCase()}`;
  if (range.from === 1 && range.to === range.total) {
    return `${range.total} ${plural.toLowerCase()}`;
  }

  return `${plural} ${range.from} à ${range.to} sur ${range.total}`;
}

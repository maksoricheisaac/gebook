/**
 * Les bandeaux des quatre pages de listes, sortis des pages elles-mêmes.
 *
 * Chaque page a désormais un `loading.tsx` qui affiche son bandeau réel avant
 * que les données n'arrivent — c'est ce qui rend l'attente lisible plutôt que
 * blanche. Le bandeau est donc rendu à deux endroits, et deux copies d'un même
 * texte finissent toujours par diverger : elles n'en font qu'une ici.
 *
 * Aucun de ces textes ne dépend d'une donnée : ils peuvent s'afficher avant
 * tout appel à l'API, et c'est précisément pourquoi ils font un bon écran
 * d'attente.
 */
export interface BannerCopy {
  overline: string;
  title: string;
  description: string;
  size?: "narrow" | "default" | "wide";
}

export const BOOKS_BANNER: BannerCopy = {
  overline: "Catalogue",
  title: "Tous les livres",
  description:
    "Numériques ou brochés, écrits par des auteurs indépendants ou publiés par des maisons d’édition.",
};

export const AUTHORS_BANNER: BannerCopy = {
  overline: "Annuaire",
  title: "Les auteurs",
  description:
    "Romanciers, poètes, chercheurs, cuisinières : rencontrez les voix du catalogue.",
};

export const GENRES_BANNER: BannerCopy = {
  overline: "Catalogue",
  title: "Parcourir par genre",
  description: "Chaque genre ouvre sur les ouvrages publiés qui lui appartiennent.",
  size: "default",
};

export const PUBLISHERS_BANNER: BannerCopy = {
  overline: "Qui publie sur GeBook",
  title: "Celles et ceux qui publient",
  description:
    "Maisons d’édition, auteurs indépendants, collectifs et organisations culturelles. Chaque éditeur a sa propre vitrine et son propre catalogue.",
  size: "default",
};

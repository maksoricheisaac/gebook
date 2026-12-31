import type { MetadataRoute } from "next";

import { fetchAuthors, fetchWorks } from "@/src/lib/server/catalog";
import { fetchTenantsPublic } from "@/src/lib/server/tenant-public";
import { siteUrl } from "@/src/lib/shared/site-url";
import type { Paginated } from "@gebook/shared/domain/api-types";

/**
 * Plan du site.
 *
 * Trois choix méritent d'être écrits, parce qu'ils sautent aux yeux à la
 * lecture du fichier :
 *
 *  - **Pas de `changeFrequency`.** C'est une déclaration invérifiable : rien
 *    dans l'API ne dit à quelle fréquence une fiche change. Annoncer
 *    « weekly » parce que ça fait sérieux, c'est inventer une donnée.
 *  - **`lastModified` seulement pour les œuvres**, à partir de `publishedAt`,
 *    la seule date que l'API expose. Les auteurs et les maisons d'édition n'en
 *    ont aucune : leurs entrées sortent sans ce champ plutôt qu'avec la date
 *    du jour, qui dirait à chaque passage que la page vient de changer.
 *  - **Un plafond de pages.** Une liste paginée sans borne est une boucle qui
 *    attend une panne d'API pour ne jamais finir. Le protocole limite de toute
 *    façon un plan à 50 000 URL.
 *
 * Si l'API ne répond pas, le plan sort avec ses seules pages fixes : un
 * `sitemap.xml` incomplet vaut mieux qu'une 500 à chaque passage de robot.
 */

const PER_PAGE = 100;
const MAX_PAGES = 50;

/** Parcourt une liste paginée jusqu'au bout, sous plafond. */
async function collect<T>(load: (page: number) => Promise<Paginated<T>>): Promise<T[]> {
  const out: T[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const result = await load(page);
    out.push(...result.data);
    totalPages = Math.min(result.meta.totalPages, MAX_PAGES);
    page += 1;
  } while (page <= totalPages);

  return out;
}

/** Une liste absente ne doit pas emporter le plan entier. */
async function safely<T>(load: () => Promise<T[]>, label: string): Promise<T[]> {
  try {
    return await load();
  } catch (error) {
    console.error(`[sitemap] ${label} indisponible :`, error);
    return [];
  }
}

/**
 * Pages fixes. Les espaces privés et le tunnel d'achat n'y sont pas : ils sont
 * déjà refusés aux robots par `robots.ts`, et une page qui ne rend qu'une
 * redirection vers `/login` n'a rien à faire dans un plan.
 */
const STATIC_PAGES: { path: string; priority: number }[] = [
  { path: "/", priority: 1 },
  { path: "/books", priority: 0.9 },
  { path: "/genres", priority: 0.7 },
  { path: "/authors", priority: 0.7 },
  { path: "/publishers", priority: 0.6 },
  { path: "/publish", priority: 0.6 },
  { path: "/about", priority: 0.4 },
  { path: "/contact", priority: 0.4 },
  { path: "/faq", priority: 0.4 },
  { path: "/legal-notice", priority: 0.2 },
  { path: "/privacy", priority: 0.2 },
  { path: "/cookies", priority: 0.2 },
  { path: "/terms-of-sale", priority: 0.2 },
  { path: "/terms-of-use", priority: 0.2 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [works, authors, publishers] = await Promise.all([
    safely(
      () => collect((page) => fetchWorks({ page, perPage: PER_PAGE })),
      "le catalogue",
    ),
    safely(
      () => collect((page) => fetchAuthors({ page, perPage: PER_PAGE })),
      "les auteurs",
    ),
    safely(
      () => collect((page) => fetchTenantsPublic({ page, perPage: PER_PAGE })),
      "les maisons d'édition",
    ),
  ]);

  return [
    ...STATIC_PAGES.map(({ path, priority }) => ({
      url: siteUrl(path),
      priority,
    })),
    ...works.map((work) => ({
      url: siteUrl(`/books/${work.slug}`),
      ...(work.publishedAt ? { lastModified: new Date(work.publishedAt) } : {}),
      priority: 0.8,
    })),
    ...authors.map((author) => ({
      url: siteUrl(`/authors/${author.slug}`),
      priority: 0.5,
    })),
    ...publishers.map((publisher) => ({
      url: siteUrl(`/publishers/${publisher.slug}`),
      priority: 0.5,
    })),
  ];
}

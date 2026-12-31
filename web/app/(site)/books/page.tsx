import Link from "next/link";
import type { Metadata } from "next";
import { RotateCcw } from "lucide-react";

import { BookGrid } from "@/src/components/catalog/book-grid";
import { CatalogFilters } from "@/src/components/catalog/catalog-filters";
import { CatalogSearch, CatalogSort } from "@/src/components/catalog/catalog-toolbar";
import { Pagination } from "@/src/components/catalog/pagination";
import { Container } from "@/src/components/layout/page-shell";
import { Button } from "@gebook/shared/ui/button";
import {
  fetchAuthorOptions,
  fetchCategories,
  fetchWorks,
  FORMAT_OPTIONS,
  isFormatType,
  isWorksSort,
  type WorksFilters,
} from "@/src/lib/server/catalog";

/** Voir la note dans `app/(site)/page.tsx` : la CI construit sans API active. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tous les livres",
  description:
    "Le catalogue GeBook : romans, essais, poésie et jeunesse, en numérique et en broché, par des auteurs indépendants et des maisons d’édition.",
  alternates: { canonical: "/books" },
};

/**
 * Catalogue.
 *
 * Trois bandes, dans l'ordre où l'on s'en sert : le bandeau de marque qui
 * porte la recherche, puis les facettes à gauche et la grille à droite.
 *
 * Le bandeau sombre est celui de l'accueil et de `/genres` — c'est la même
 * entrée de catalogue, elle doit se reconnaître. La recherche y est montée
 * parce qu'elle était jusqu'ici coincée en haut à droite, à la même taille
 * qu'un champ de formulaire, alors que c'est le premier geste du visiteur qui
 * sait ce qu'il cherche. Le tri, lui, reste collé au nombre de résultats
 * qu'il réordonne.
 *
 * Le tri par défaut est « Nouveautés », comme le montre le document : la mise
 * en avant garde sa place sur l'accueil (« À découvrir ») et reste accessible
 * ici sous « Notre sélection », mais elle ne décide plus de ce qu'on voit en
 * premier dans le catalogue complet.
 *
 * **Décomptes.** Ceux des formats sont recalculés à chaque recherche : ils
 * répondent exactement à « combien de résultats si je choisis ce format ». Ceux
 * des genres et des auteurs sont les totaux publiés, que l'API donne tels
 * quels ; ils ne sont donc affichés que lorsqu'aucun autre filtre ne restreint
 * déjà la liste, faute de quoi ils annonceraient un nombre que le clic ne
 * tiendrait pas. Les recalculer genre par genre coûterait une requête par
 * genre à chaque affichage.
 */
export default async function CatalogPage(props: PageProps<"/books">) {
  const searchParams = await props.searchParams;

  const q = firstValue(searchParams.q) ?? "";
  const category = firstValue(searchParams.category) ?? "";
  const format = firstValue(searchParams.format) ?? "";
  const author = firstValue(searchParams.author) ?? "";
  const priceMin = positiveInteger(firstValue(searchParams.priceMin));
  const priceMax = positiveInteger(firstValue(searchParams.priceMax));
  const sortParam = firstValue(searchParams.sort) ?? "";
  const sort = isWorksSort(sortParam) ? sortParam : "newest";
  const page = Math.max(1, Number(firstValue(searchParams.page)) || 1);

  const filters: WorksFilters = {
    q: q || undefined,
    category: category || undefined,
    author: author || undefined,
    format: isFormatType(format) ? format : undefined,
    priceMin,
    priceMax,
    sort,
  };

  const [works, categories, authors, ...formatCounts] = await Promise.all([
    fetchWorks({ ...filters, page }),
    fetchCategories(),
    // Les OPTIONS du filtre, pas la liste paginée : un menu déroulant qui
    // ne proposerait que les 24 premiers auteurs serait un filtre qui ment.
    fetchAuthorOptions(),
    // `perPage: 1` : seul `meta.total` nous intéresse ici. Le format courant est
    // volontairement écarté des critères, sinon chaque décompte ne compterait
    // que lui-même.
    ...FORMAT_OPTIONS.map((option) =>
      fetchWorks({ ...filters, format: option.value, perPage: 1 }),
    ),
  ]);

  const hasFilters =
    q !== "" ||
    category !== "" ||
    format !== "" ||
    author !== "" ||
    priceMin !== undefined ||
    priceMax !== undefined;

  /*
   * Un décompte global ne vaut que si rien d'autre ne restreint la liste.
   * Au-delà, il dirait « Roman 7 » à côté d'une recherche qui n'en rend qu'un.
   */
  const narrowed =
    q !== "" || author !== "" || priceMin !== undefined || priceMax !== undefined;

  const activeCategories = categories
    .filter((item) => item.workCount > 0 || item.slug === category)
    .map((item) => ({ ...item, count: narrowed ? null : item.workCount }));

  const authorOptions = authors.map((item) => ({
    value: item.slug,
    label: item.penName,
    count: narrowed ? null : item.workCount,
  }));

  const formatOptions = FORMAT_OPTIONS.map((option, index) => ({
    value: option.value,
    label: option.label,
    count: formatCounts[index]?.meta.total ?? null,
  }));

  return (
    <>
      <section className="surface-brand surface-hero">
        <Container size="wide" className="py-12 lg:py-16">
          <p className="type-overline">Catalogue</p>
          <h1 className="type-page mt-2">Tous les livres</h1>
          <p className="type-lead mt-3 max-w-xl text-pretty">
            Numériques ou brochés, écrits par des auteurs indépendants ou publiés par des
            maisons d’édition.
          </p>

          <CatalogSearch currentQuery={q} className="mt-8 max-w-xl" />
        </Container>
      </section>

      <Container size="wide" className="mt-section-sm md:mt-section pb-20">
        {/*
         * `grid-cols-[minmax(0,1fr)]` même sur une seule colonne : sans gabarit
         * explicite, une grille se donne une colonne dimensionnée au contenu
         * (`max-content`). La grille de couvertures imbriquée réclamait alors sa
         * largeur idéale et débordait de l'écran — deux colonnes de 346 px dans
         * un téléphone de 390 px.
         */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
          <CatalogFilters
            categories={activeCategories}
            formats={formatOptions}
            authors={authorOptions}
            hasFilters={hasFilters}
            current={{
              q,
              category,
              format,
              author,
              priceMin: priceMin === undefined ? "" : String(priceMin),
              priceMax: priceMax === undefined ? "" : String(priceMax),
            }}
          />

          <div>
            {/*
             * La rangée de résultats : ce que la recherche a trouvé à gauche,
             * ce qui le réordonne à droite. `aria-live` annonce le nouveau
             * nombre après un filtrage sans interrompre la saisie en cours.
             */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <p aria-live="polite" className="type-secondary text-muted-foreground">
                <strong className="text-secondary font-semibold tnum">
                  {works.meta.total}
                </strong>{" "}
                {works.meta.total > 1 ? "livres" : "livre"}
                {hasFilters && (
                  <>
                    {" · "}
                    <Link
                      href="/books"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      <RotateCcw
                        aria-hidden
                        className="mr-1 inline size-3.5 align-text-bottom"
                      />
                      Tout effacer
                    </Link>
                  </>
                )}
              </p>

              <CatalogSort currentSort={sort} />
            </div>

            <BookGrid
              works={works.data}
              priorityCount={4}
              emptyTitle={
                hasFilters
                  ? "Aucun livre ne correspond à cette recherche"
                  : "Le catalogue est encore vide"
              }
              emptyDescription={
                hasFilters
                  ? "Essayez un autre mot-clé, élargissez le genre ou la fourchette de prix."
                  : "Les premiers livres seront publiés très prochainement."
              }
              emptyAction={
                hasFilters ? (
                  <Button asChild variant="outline">
                    <Link href="/books">Réinitialiser la recherche</Link>
                  </Button>
                ) : (
                  <Button asChild variant="outline">
                    <Link href="/authors">Découvrir les auteurs</Link>
                  </Button>
                )
              }
            />

            {/*
             * La ligne de repère (« Livres 1 à 12 sur 24 ») est désormais rendue
             * par la pagination elle-même, qui sait déjà la composer : la page
             * la calculait une seconde fois à côté, et les deux pouvaient
             * diverger à la première retouche.
             */}
            <Pagination
              page={works.meta.page}
              totalPages={works.meta.totalPages}
              perPage={works.meta.perPage}
              total={works.meta.total}
              noun="Livre"
              buildHref={(targetPage) =>
                buildCatalogHref({
                  q,
                  category,
                  format,
                  author,
                  priceMin,
                  priceMax,
                  sort,
                  page: targetPage,
                })
              }
            />
          </div>
        </div>
      </Container>
    </>
  );
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Entier positif, ou rien.
 *
 * Un prix négatif ou non numérique dans l'adresse ne doit pas partir vers
 * l'API : elle le refuserait par un 400, et le visiteur verrait une page
 * d'erreur là où une adresse bricolée mérite simplement d'être ignorée.
 */
function positiveInteger(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return undefined;
  return parsed;
}

function buildCatalogHref(filters: {
  q: string;
  category: string;
  format: string;
  author: string;
  priceMin: number | undefined;
  priceMax: number | undefined;
  sort: string;
  page: number;
}): string {
  const params = new URLSearchParams();

  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.format) params.set("format", filters.format);
  if (filters.author) params.set("author", filters.author);
  if (filters.priceMin !== undefined) params.set("priceMin", String(filters.priceMin));
  if (filters.priceMax !== undefined) params.set("priceMax", String(filters.priceMax));
  // « Nouveautés » est le tri par défaut : il n'a pas à encombrer l'adresse.
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));

  const query = params.toString();
  return query ? `/books?${query}` : "/books";
}

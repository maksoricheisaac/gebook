import Link from "next/link";
import type { Metadata } from "next";

import { BookGrid } from "@/src/components/catalog/book-grid";
import { CatalogFilters } from "@/src/components/catalog/catalog-filters";
import { CatalogToolbar } from "@/src/components/catalog/catalog-toolbar";
import { Pagination } from "@/src/components/catalog/pagination";
import { pageRange, pageRangeLabel } from "@gebook/shared/domain/pagination";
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
  alternates: { canonical: "/livres" },
};

/**
 * Catalogue.
 *
 * Facettes à gauche, grille à droite, recherche et tri au-dessus — la
 * disposition du document validé.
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
export default async function CatalogPage(props: PageProps<"/livres">) {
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
    <Container size="wide" className="pb-20">
      <div className="grid gap-6 pt-10 pb-10 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-10">
        <div className="max-w-xl">
          <h1 className="type-page text-secondary">Tous les livres</h1>
          <p className="type-lead text-muted-foreground mt-3 text-pretty">
            Numériques ou brochés, écrits par des auteurs indépendants ou publiés par des
            maisons d’édition.
          </p>
        </div>

        <CatalogToolbar currentQuery={q} currentSort={sort} />
      </div>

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
          {/* `aria-live` : après un filtrage, le nombre de résultats est annoncé
              sans interrompre ce que l'utilisateur est en train de faire. */}
          <p aria-live="polite" className="type-secondary text-muted-foreground mb-5">
            <strong className="text-secondary font-semibold tnum">
              {works.meta.total}
            </strong>{" "}
            {works.meta.total > 1 ? "livres" : "livre"}
          </p>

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
                  <Link href="/livres">Réinitialiser la recherche</Link>
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href="/auteurs">Découvrir les auteurs</Link>
                </Button>
              )
            }
          />

          {works.data.length > 0 && (
            <div className="mt-12 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="type-secondary text-muted-foreground tnum">
                {pageRangeLabel(
                  pageRange(works.meta.page, works.meta.perPage, works.meta.total),
                  "Livre",
                )}
              </p>

              <Pagination
                page={works.meta.page}
                totalPages={works.meta.totalPages}
                className="justify-start pt-0 sm:justify-end"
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
          )}
        </div>
      </div>
    </Container>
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
  return query ? `/livres?${query}` : "/livres";
}

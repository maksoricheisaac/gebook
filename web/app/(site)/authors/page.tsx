import Link from "next/link";
import type { Metadata } from "next";

import { AuthorCard } from "@/src/components/catalog/author-card";
import { BannerSearch } from "@/src/components/catalog/banner-search";
import { FilterChip } from "@/src/components/catalog/filter-chip";
import { Container, PageBanner } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@gebook/shared/ui/button";
import { EmptyState } from "@gebook/shared/ui/states";
import { Pagination } from "@/src/components/catalog/pagination";
import { fetchAuthors, fetchCategories } from "@/src/lib/server/catalog";

/** Voir la note dans `app/(site)/page.tsx` : la CI construit sans API active. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Les auteurs",
  description:
    "Romanciers, poètes, chercheurs, cuisinières : les voix du catalogue GeBook.",
  alternates: { canonical: "/authors" },
};

/**
 * Annuaire des auteurs.
 *
 * Bandeau de marque et recherche, rangée de genres, puis la grille — la même
 * entrée que le catalogue et les éditeurs. Les trois répertoires du site se
 * parcourent du même geste ; les voir se ressembler n'est pas une économie de
 * code, c'est ce qui permet d'apprendre le site une fois.
 *
 * Le filtre par genre s'appuie sur le paramètre `category` de `GET /authors` :
 * il ne garde que les auteurs ayant au moins une œuvre réellement visible dans
 * ce rayon. Les genres sans aucun livre publié sont écartés de la rangée, pour
 * ne pas offrir une porte qui n'ouvre sur rien.
 */
export default async function AuthorsPage(props: PageProps<"/authors">) {
  const searchParams = await props.searchParams;

  const q = firstValue(searchParams.q) ?? "";
  const category = firstValue(searchParams.category) ?? "";
  const page = pageParam(searchParams.page);

  const [authors, categories] = await Promise.all([
    fetchAuthors({ q: q || undefined, category: category || undefined, page }),
    fetchCategories(),
  ]);

  const activeCategories = categories.filter(
    (item) => item.workCount > 0 || item.slug === category,
  );
  const hasFilters = q !== "" || category !== "";

  return (
    <>
      <PageBanner
        overline="Annuaire"
        title="Les auteurs"
        description="Romanciers, poètes, chercheurs, cuisinières : rencontrez les voix du catalogue."
      >
        <BannerSearch
          action="/authors"
          label="Chercher un auteur"
          placeholder="Nom de l’auteur"
          currentQuery={q}
        />
      </PageBanner>

      <Container size="wide" className="mt-section-sm md:mt-section pb-20">
        <AuthorGenres categories={activeCategories} current={category} />

        {authors.data.length === 0 ? (
          <div className="mt-12">
            <EmptyState
              title={
                hasFilters
                  ? "Aucun auteur ne correspond à cette recherche"
                  : "Aucun auteur n’est publié pour le moment"
              }
              description={
                hasFilters
                  ? "Essayez un autre nom, ou retirez le genre sélectionné."
                  : "Les premières fiches d’auteur arriveront avec les prochaines publications."
              }
            >
              <Button asChild variant="outline">
                <Link href={hasFilters ? "/authors" : "/books"}>
                  {hasFilters ? "Réinitialiser la recherche" : "Voir le catalogue"}
                </Link>
              </Button>
            </EmptyState>
          </div>
        ) : (
          <Reveal
            as="ul"
            stagger={0.05}
            className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {authors.data.map((author) => (
              <li key={author.id}>
                <AuthorCard author={author} />
              </li>
            ))}
          </Reveal>
        )}

        <Pagination
          page={authors.meta.page}
          totalPages={authors.meta.totalPages}
          perPage={authors.meta.perPage}
          total={authors.meta.total}
          noun="Auteur"
          buildHref={(targetPage) =>
            buildAuthorsHref({
              q,
              category,
              page: targetPage === 1 ? undefined : targetPage,
            })
          }
        />
      </Container>
    </>
  );
}

/** Première page implicite : `?page=1` n'apparaît jamais dans l'adresse. */
function pageParam(value: string | string[] | undefined): number {
  const parsed = Number.parseInt(firstValue(value) ?? "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function buildAuthorsHref({
  q,
  category,
  page,
}: {
  q?: string;
  category?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (page !== undefined) params.set("page", String(page));
  const query = params.toString();
  return query === "" ? "/authors" : `/authors?${query}`;
}

/**
 * Rangée de genres.
 *
 * Des liens, pas des boutons : chaque genre a son adresse, donc il se partage
 * et répond au bouton « précédent ». Composant serveur — il n'y a rien à
 * saisir ici, contrairement au champ de recherche.
 */
function AuthorGenres({
  categories,
  current,
}: {
  categories: { id: string; slug: string; name: string }[];
  current: string;
}) {
  if (categories.length === 0) return null;

  return (
    <nav aria-label="Genres">
      <ul className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
        <li className="shrink-0">
          <FilterChip href="/authors" active={current === ""}>
            Tous
          </FilterChip>
        </li>
        {categories.map((category) => (
          <li key={category.id} className="shrink-0">
            <FilterChip
              href={
                current === category.slug
                  ? "/authors"
                  : `/authors?category=${category.slug}`
              }
              active={current === category.slug}
            >
              {category.name}
            </FilterChip>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

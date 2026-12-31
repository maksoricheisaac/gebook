import Link from "next/link";
import type { Metadata } from "next";

import { AuthorCard } from "@/src/components/catalog/author-card";
import { AuthorFilters } from "@/src/components/catalog/author-filters";
import { Container } from "@/src/components/layout/page-shell";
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
  alternates: { canonical: "/auteurs" },
};

/**
 * Annuaire des auteurs.
 *
 * Recherche en haut à droite, rangée de genres, puis la grille — la
 * disposition du document validé.
 *
 * Le filtre par genre s'appuie sur le paramètre `category` de `GET /authors` :
 * il ne garde que les auteurs ayant au moins une œuvre réellement visible dans
 * ce rayon. Les genres sans aucun livre publié sont écartés de la rangée, pour
 * ne pas offrir une porte qui n'ouvre sur rien.
 */
export default async function AuthorsPage(props: PageProps<"/auteurs">) {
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
    <Container size="wide" className="pb-20">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pt-10 pb-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-10">
        <div className="max-w-xl">
          <h1 className="type-page text-secondary">Les auteurs</h1>
          <p className="type-lead text-muted-foreground mt-3 text-pretty">
            Romanciers, poètes, chercheurs, cuisinières : rencontrez les voix du
            catalogue.
          </p>
        </div>

        <AuthorFilters currentQuery={q} />
      </div>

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
              <Link href={hasFilters ? "/auteurs" : "/livres"}>
                {hasFilters ? "Réinitialiser la recherche" : "Voir le catalogue"}
              </Link>
            </Button>
          </EmptyState>
        </div>
      ) : (
        <Reveal
          as="ul"
          stagger={0.05}
          className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3"
        >
          {authors.data.map((author) => (
            <li key={author.id}>
              <AuthorCard author={author} layout="stacked" />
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
  return query === "" ? "/auteurs" : `/auteurs?${query}`;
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
          <GenreChip href="/auteurs" active={current === ""}>
            Tous
          </GenreChip>
        </li>
        {categories.map((category) => (
          <li key={category.id} className="shrink-0">
            <GenreChip
              href={
                current === category.slug
                  ? "/auteurs"
                  : `/auteurs?category=${category.slug}`
              }
              active={current === category.slug}
            >
              {category.name}
            </GenreChip>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function GenreChip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-pressed={active}
      className={
        active
          ? "type-secondary border-primary bg-primary text-primary-foreground inline-flex shrink-0 items-center rounded-full border px-3.5 py-1.5 whitespace-nowrap font-semibold"
          : "type-secondary border-border text-secondary hover:border-primary hover:text-primary inline-flex shrink-0 items-center rounded-full border px-3.5 py-1.5 whitespace-nowrap transition-colors duration-[var(--duration-fast)]"
      }
    >
      {children}
    </Link>
  );
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

import type { Metadata } from "next";
import Link from "next/link";

import { CategoryCard } from "@/src/components/catalog/category-card";
import { Container } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@gebook/shared/ui/button";
import { EmptyState } from "@gebook/shared/ui/states";
import { fetchCategories, fetchWorks } from "@/src/lib/server/catalog";

/**
 * Rendu dynamique forcé, comme le reste du catalogue : la CI construit le
 * frontend sans backend actif, et cette page dépend entièrement de l'API.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Genres",
  description:
    "Parcourez le catalogue GeBook par genre : romans, essais, poésie, jeunesse et plus encore.",
};

/**
 * Index des genres.
 *
 * Cette page existe parce que « Genres » est une entrée de la navigation
 * principale, et qu'une entrée de navigation doit mener quelque part. Elle ne
 * duplique pas le catalogue : elle en donne les portes, avec pour chacune trois
 * couvertures réelles et le nombre réel d'ouvrages.
 *
 * Les genres vides sont masqués. Un genre sans livre mène à « aucun résultat »,
 * et une grille de portes fermées est pire qu'une grille plus courte.
 */
export default async function GenresPage() {
  const categories = await fetchCategories();
  const active = categories.filter((category) => category.workCount > 0);

  /*
   * Une requête par genre pour ses trois couvertures, toutes en parallèle et
   * mises en cache une minute comme le reste du catalogue. Aucune route ne
   * porte cette information sur la catégorie elle-même.
   */
  const covers = await Promise.all(
    active.map((category) =>
      fetchWorks({ category: category.slug, perPage: 3 }).then((page) => page.data),
    ),
  );

  return (
    <>
      <section className="surface-brand surface-hero">
        <Container className="py-12 lg:py-16">
          <p className="type-overline">Catalogue</p>
          <h1 className="type-page mt-2">Parcourir par genre</h1>
          <p className="type-lead mt-3 max-w-xl text-pretty">
            Chaque genre ouvre sur les ouvrages publiés qui lui appartiennent.
          </p>
        </Container>
      </section>

      <Container className="mt-section-sm md:mt-section-lg mb-section-sm md:mb-section-lg">
        {active.length > 0 ? (
          <Reveal stagger={0.04} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {active.map((category, index) => (
              <CategoryCard
                key={category.id}
                category={category}
                covers={covers[index] ?? []}
              />
            ))}
          </Reveal>
        ) : (
          <EmptyState
            title="Aucun genre à parcourir pour l’instant"
            description="Les genres apparaîtront ici dès qu’un ouvrage y sera publié."
          >
            <Button asChild variant="soft">
              <Link href="/livres">Voir tout le catalogue</Link>
            </Button>
          </EmptyState>
        )}
      </Container>
    </>
  );
}

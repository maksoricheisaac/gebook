import Link from "next/link";

import { AuthorCard } from "@/src/components/catalog/author-card";
import { BookCarousel } from "@/src/components/catalog/book-carousel";
import { BookGrid } from "@/src/components/catalog/book-grid";
import { CategoryCard } from "@/src/components/catalog/category-card";
import {
  HOME_STEPS,
  HomeEntryCards,
  HomeHero,
  MonthlyRead,
} from "@/src/components/catalog/home-sections";
import { Container, SectionHeader } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@gebook/shared/ui/button";
import { fetchAuthors, fetchCategories, fetchWorks } from "@/src/lib/server/catalog";

/**
 * Rendu dynamique forcé : la CI construit le frontend sans backend actif (job
 * séparé du job API), et cette page dépend entièrement de PostgreSQL. La rendre
 * statique ferait échouer `next build` faute de pouvoir joindre l'API.
 */
export const dynamic = "force-dynamic";

/** Nombre de genres illustrés sur l'accueil. L'index complet vit sur `/genres`. */
const HOME_GENRES = 4;

/**
 * Accueil.
 *
 * Ordre des sections : hero → quatre portes → à découvrir → lecture du mois →
 * genres → nouveautés → auteurs → comment ça marche → bandeau auteurs.
 *
 * **Trois blocs attendus d'un tel accueil n'y sont pas, et pas par oubli :**
 *
 *   - « Meilleures ventes » : aucune route publique n'expose de classement de
 *     ventes (`authors/me/sales` est privé et réservé à l'auteur lui-même).
 *     Un classement inventé serait un faux chiffre affiché sur la page la plus
 *     vue du site ;
 *   - les avis et les notes : le modèle de données n'en a pas ;
 *   - la lettre d'information : aucun point d'entrée ne la reçoit, et un champ
 *     e-mail qui n'inscrit à rien est un faux formulaire.
 */
export default async function HomePage() {
  const [featured, newest, categories, authors] = await Promise.all([
    fetchWorks({ featured: true, perPage: 12 }),
    // `sort: "newest"` et non l'ordre par défaut : sans lui, « Nouveautés »
    // commencerait par la sélection éditoriale, qui peut dater de six mois.
    fetchWorks({ sort: "newest", perPage: 8 }),
    fetchCategories(),
    fetchAuthors({ perPage: 4 }),
  ]);

  // Les genres vides ne sont pas des portes : les proposer mène à une page
  // « aucun résultat », ce qui est la pire première impression du catalogue.
  const activeCategories = categories.filter((category) => category.workCount > 0);
  const homeCategories = activeCategories.slice(0, HOME_GENRES);

  /*
   * Les couvertures des genres sont chargées après coup, et en parallèle : une
   * carte de genre montre trois œuvres du genre, information qu'aucune route de
   * catégories ne porte. Quatre genres font quatre appels, tous mis en cache
   * une minute comme le reste du catalogue.
   */
  const genreCovers = await Promise.all(
    homeCategories.map((category) =>
      fetchWorks({ category: category.slug, perPage: 3 }).then((page) => page.data),
    ),
  );

  const spotlight = featured.data[0];
  const toDiscover = featured.data.slice(1);

  /*
   * Une œuvre déjà vue plus haut ne se répète pas dans « Nouveautés » : sur un
   * catalogue jeune, les deux sections renvoient largement les mêmes titres et
   * la page se met à bégayer.
   */
  const shown = new Set([spotlight?.id, ...toDiscover.map((work) => work.id)]);
  const latest = newest.data.filter((work) => !shown.has(work.id));

  /*
   * Les couvertures du hero : la sélection d'abord, les nouveautés ensuite, et
   * jamais deux fois la même œuvre. Avec moins de quatre livres au catalogue,
   * la composition s'adapte au lieu de dupliquer une couverture.
   */
  const heroCovers = dedupeById([...featured.data, ...newest.data]).slice(0, 4);

  return (
    <>
      <HomeHero
        covers={heroCovers}
        workCount={newest.meta.total}
        authorCount={authors.meta.total}
        genreCount={activeCategories.length}
      />

      <HomeEntryCards />

      {toDiscover.length > 0 && (
        <Container className="mt-section-sm md:mt-section-lg">
          <BookCarousel
            works={toDiscover}
            overline="Sélection de l’équipe"
            title="À découvrir"
            href="/livres?sort=featured"
            linkLabel="Tout voir"
          />
        </Container>
      )}

      {spotlight && (
        <div className="mt-section-sm md:mt-section-lg">
          <MonthlyRead work={spotlight} />
        </div>
      )}

      {homeCategories.length > 0 && (
        <Container className="mt-section-sm md:mt-section-lg">
          <SectionHeader
            overline="Par thème"
            title="Genres"
            href="/genres"
            linkLabel="Tous les genres"
          />
          <Reveal stagger={0.05} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {homeCategories.map((category, index) => (
              <CategoryCard
                key={category.id}
                category={category}
                covers={genreCovers[index] ?? []}
              />
            ))}
          </Reveal>
        </Container>
      )}

      {latest.length > 0 && (
        <Container className="mt-section-sm md:mt-section-lg">
          <SectionHeader
            overline="Dernières parutions"
            title="Nouveautés"
            href="/livres?sort=newest"
            linkLabel="Tout voir"
          />
          <BookGrid works={latest} />
        </Container>
      )}

      {authors.data.length > 0 && (
        <Container className="mt-section-sm md:mt-section-lg">
          <SectionHeader
            overline="Les voix de GeBook"
            title="Celles et ceux qui écrivent"
            href="/auteurs"
            linkLabel="Tous les auteurs"
          />
          <Reveal stagger={0.06} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {authors.data.map((author) => (
              <AuthorCard key={author.id} author={author} variant="compact" />
            ))}
          </Reveal>
        </Container>
      )}

      <section className="bg-surface-alt mt-section-sm md:mt-section-lg py-14 md:py-20">
        <Container>
          <SectionHeader overline="En trois temps" title="Comment ça marche" />
          <Reveal as="ol" stagger={0.08} className="grid gap-4 md:grid-cols-3">
            {HOME_STEPS.map(({ icon: Icon, title, description }, index) => (
              <li key={title} className="card-surface p-6">
                <span className="bg-soft rounded-pill grid size-11 place-items-center">
                  <Icon aria-hidden className="text-ink-700 size-5" />
                </span>
                <p className="type-overline mt-4">Étape {index + 1}</p>
                <h3 className="type-panel text-secondary mt-1">{title}</h3>
                <p className="type-secondary mt-2 text-pretty">{description}</p>
              </li>
            ))}
          </Reveal>
        </Container>
      </section>

      <Container className="mt-section-sm md:mt-section-lg mb-section-sm md:mb-section-lg">
        {/*
         * Bandeau auteurs, en vert foncé : c'est le seul endroit de l'accueil
         * où le vert porte un aplat plutôt qu'un bouton. Il sépare nettement
         * l'appel aux auteurs du reste de la page, qui s'adresse aux lecteurs.
         */}
        <div className="bg-leaf-800 rounded-banner overflow-hidden">
          <div className="grid items-center gap-8 p-8 sm:p-12 lg:grid-cols-2">
            <div>
              <p className="type-overline text-gold-300">Auteurs et éditeurs</p>
              <h2 className="type-section mt-2 text-balance text-white">
                Votre livre mérite ses lecteurs
              </h2>
            </div>

            <div>
              <p className="text-leaf-100 text-pretty">
                Déposez votre œuvre, fixez vos prix par format et suivez vos ventes depuis
                un espace conçu pour les auteurs et les maisons d’édition.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild size="lg" variant="accent">
                  <Link href="/publier">Publier mon livre</Link>
                </Button>
                <Button asChild size="lg" variant="soft">
                  <Link href="/creer-un-espace">Inscrire une maison d’édition</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </>
  );
}

/** Garde le premier exemplaire de chaque œuvre, dans l'ordre reçu. */
function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

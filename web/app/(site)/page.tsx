import Link from "next/link";

import { AuthorCard } from "@/src/components/catalog/author-card";
import { BookGrid } from "@/src/components/catalog/book-grid";
import { HOME_STEPS, HomeHero } from "@/src/components/catalog/home-sections";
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

/*
 * Rangées de six sur grand écran, comme le document validé : l'accueil montre
 * un échantillon large, là où le catalogue, lui, laisse de la place aux
 * couvertures. À quatre colonnes, les deux dernières vignettes d'une rangée de
 * six tombaient seules sur une ligne, à côté d'un vide de la moitié de l'écran.
 */
const HOME_ROW = "lg:grid-cols-4 xl:grid-cols-6";

/**
 * Accueil.
 *
 * Suite des sections du document validé : lecture du mois → à découvrir →
 * nouveautés → par genre → les auteurs → comment ça marche → publier.
 *
 * Trois sections de la maquette n'y figurent pas, et pas par oubli :
 *
 *   - « Meilleures ventes » : aucune route publique n'expose de classement de
 *     ventes (`authors/me/sales` est privé et réservé à l'auteur lui-même). Le
 *     document demande lui-même de ne l'afficher « que si les données
 *     existent » ; les inventer serait exactement ce que la règle n° 7
 *     interdit. Besoin consigné dans `docs/REFONTE_DESIGN_VALIDE.md`.
 *   - La citation d'autrice : l'API n'expose aucun champ « citation » sur un
 *     auteur. Une phrase écrite ici serait attribuée à une personne réelle
 *     sans qu'elle l'ait dite.
 *   - La lettre d'information : le document la marque « fonctionnalité à
 *     confirmer » et aucun point d'entrée ne la reçoit. Un champ e-mail qui
 *     n'inscrit à rien est un faux formulaire.
 */
export default async function HomePage() {
  const [featured, newest, categories, authors] = await Promise.all([
    fetchWorks({ featured: true, perPage: 7 }),
    // `sort: "newest"` et non l'ordre par défaut : sans lui, « Nouveautés »
    // commencerait par la sélection éditoriale, qui peut dater de six mois.
    fetchWorks({ sort: "newest", perPage: 6 }),
    fetchCategories(),
    // Quatre fiches sont montrées : la page en demande quatre, plutôt que de
    // charger l'annuaire entier pour en jeter le reste.
    fetchAuthors({ perPage: 4 }),
  ]);

  // Les catégories vides ne sont pas des portes : les proposer mène à une page
  // « aucun résultat », ce qui est la pire première impression du catalogue.
  const activeCategories = categories.filter((category) => category.workCount > 0);

  const spotlight = featured.data[0];
  const toDiscover = featured.data.slice(1, 7);

  /*
   * Une œuvre déjà vue dans « À découvrir » ne se répète pas dans
   * « Nouveautés » : sur un catalogue jeune, les deux sections renvoient
   * largement les mêmes titres et la page se mettait à bégayer.
   */
  const shown = new Set([spotlight?.id, ...toDiscover.map((work) => work.id)]);
  const latest = newest.data.filter((work) => !shown.has(work.id));

  return (
    <>
      <HomeHero spotlight={spotlight} />

      {toDiscover.length > 0 && (
        <Container size="wide" className="py-16 sm:py-20">
          <SectionHeader
            title="À découvrir"
            description="Choisis par l’équipe GeBook"
            href="/livres"
            linkLabel="Tous les livres"
          />
          <BookGrid works={toDiscover} priorityCount={2} className={HOME_ROW} />
        </Container>
      )}

      {latest.length > 0 && (
        <Container size="wide" className="pb-16 sm:pb-20">
          <SectionHeader
            title="Nouveautés"
            href="/livres?sort=newest"
            linkLabel="Voir les nouveautés"
          />
          <BookGrid works={latest} className={HOME_ROW} />
        </Container>
      )}

      {activeCategories.length > 0 && (
        <section className="bg-workspace border-border border-y">
          <Container size="wide" className="py-16 sm:py-20">
            <SectionHeader title="Par genre" href="/livres" linkLabel="Tous les genres" />

            {/*
             * Le nombre est aligné à droite, détaché du nom : c'est ce qui permet
             * de comparer les genres d'un coup d'œil vertical, sans relire chaque
             * ligne.
             */}
            <Reveal
              as="ul"
              stagger={0.04}
              className="grid gap-x-10 gap-y-0 sm:grid-cols-2 lg:grid-cols-4"
            >
              {activeCategories.map((category) => (
                <li key={category.id}>
                  <Link
                    href={`/livres?category=${category.slug}`}
                    className="border-border hover:text-primary flex items-baseline justify-between gap-4 border-b py-3.5 transition-colors duration-[var(--duration-fast)]"
                  >
                    <span className="type-panel text-secondary min-w-0 truncate">
                      {category.name}
                    </span>
                    <span className="type-secondary text-muted-foreground tnum shrink-0">
                      {category.workCount}
                    </span>
                  </Link>
                </li>
              ))}
            </Reveal>
          </Container>
        </section>
      )}

      {authors.data.length > 0 && (
        <Container size="wide" className="py-16 sm:py-20">
          <SectionHeader
            title="Celles et ceux qui écrivent"
            href="/auteurs"
            linkLabel="Tous les auteurs"
          />
          <Reveal
            stagger={0.06}
            className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-4"
          >
            {authors.data.map((author) => (
              <AuthorCard key={author.id} author={author} layout="stacked" />
            ))}
          </Reveal>
        </Container>
      )}

      <section className="bg-workspace border-border border-y">
        <Container size="wide" className="py-16 sm:py-20">
          <SectionHeader title="Comment fonctionne GeBook" />
          <Reveal
            as="ol"
            stagger={0.08}
            className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4"
          >
            {HOME_STEPS.map(({ icon: Icon, title, description }) => (
              <li key={title}>
                <Icon aria-hidden className="text-primary size-6" />
                <h3 className="type-panel text-secondary mt-4">{title}</h3>
                <p className="text-muted-foreground type-secondary mt-2 leading-relaxed text-pretty">
                  {description}
                </p>
              </li>
            ))}
          </Reveal>
        </Container>
      </section>

      <Container size="wide" className="py-16 sm:py-20">
        <div className="border-border bg-card rounded-card border p-8 sm:p-12">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
            <h2 className="type-section text-secondary text-balance">
              Votre livre mérite ses lecteurs
            </h2>

            <div>
              <p className="text-muted-foreground text-pretty">
                Déposez votre œuvre, fixez vos prix par format et suivez vos ventes depuis
                un espace conçu pour les auteurs et les maisons d’édition.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/inscription">Devenir auteur</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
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

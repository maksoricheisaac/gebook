import Link from "next/link";
import { ArrowRight, Feather } from "lucide-react";

import { AuthorCard } from "@/src/components/catalog/author-card";
import { BookCard } from "@/src/components/catalog/book-card";
import { BookGrid } from "@/src/components/catalog/book-grid";
import {
  FormatNote,
  HOME_FORMATS,
  HOME_STEPS,
  HomeHero,
  SpotlightWork,
} from "@/src/components/catalog/home-sections";
import { Container, SectionHeader } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@/src/components/ui/button";
import { fetchAuthors, fetchCategories, fetchWorks } from "@/src/lib/server/catalog";

/**
 * Rendu dynamique forcé : la CI construit le frontend sans backend actif (job
 * séparé du job API), et cette page dépend entièrement de PostgreSQL. La rendre
 * statique ferait échouer `next build` faute de pouvoir joindre l'API.
 */
export const dynamic = "force-dynamic";

/**
 * Accueil.
 *
 * Structure : ce qu'est GeBook → ce qu'on y trouve → comment on lit → comment on
 * achète → pourquoi un compte. Chaque chiffre et chaque vignette vient de
 * PostgreSQL.
 */
export default async function HomePage() {
  const [featured, catalogTotal, categories, authors] = await Promise.all([
    fetchWorks({ featured: true, perPage: 8 }),
    fetchWorks({ perPage: 1 }),
    fetchCategories(),
    fetchAuthors(),
  ]);

  // Les catégories vides ne sont pas des portes : les proposer mène à une page
  // « aucun résultat », ce qui est la pire première impression du catalogue.
  const activeCategories = categories.filter((category) => category.workCount > 0);
  const spotlight = featured.data[0];
  const rest = featured.data.slice(1, 5);

  return (
    <>
      <HomeHero
        workCount={catalogTotal.meta.total}
        authorCount={authors.length}
        categoryCount={activeCategories.length}
      />

      {spotlight && (
        <Container size="wide" className="py-16 sm:py-24">
          <SectionHeader
            eyebrow="À la une"
            title="La sélection du moment"
            description="Les ouvrages mis en avant par nos éditeurs et auteurs, disponibles dès maintenant."
            href="/livres"
            linkLabel="Tout le catalogue"
          />

          <Reveal
            stagger={0.09}
            className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center"
          >
            <SpotlightWork work={spotlight} />

            {rest.length > 0 && (
              <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:gap-x-7">
                {rest.map((work) => (
                  <BookCard key={work.id} work={work} variant="compact" />
                ))}
              </div>
            )}
          </Reveal>
        </Container>
      )}

      {activeCategories.length > 0 && (
        <section className="bg-paper-100 border-border border-y">
          <Container size="wide" className="py-16 sm:py-20">
            <SectionHeader
              eyebrow="Par domaine"
              title="Entrer par ce qui vous intéresse"
              description="Le catalogue est organisé par domaine plutôt que par nouveauté : on y cherche un sujet, pas une date de parution."
            />

            <Reveal
              as="ul"
              stagger={0.04}
              className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(15rem,1fr))]"
            >
              {activeCategories.map((category) => (
                <li key={category.id}>
                  <Link
                    href={`/livres?category=${category.slug}`}
                    className="border-border bg-card hover:border-primary/40 hover:bg-paper-50 group flex h-full min-h-24 items-center justify-between gap-4 rounded-lg border px-5 py-5 transition-colors duration-[--duration-fast]"
                  >
                    <span className="min-w-0">
                      <span className="type-h3 text-secondary group-hover:text-primary block transition-colors duration-[--duration-fast]">
                        {category.name}
                      </span>
                      <span className="type-meta">
                        {category.workCount}{" "}
                        {category.workCount > 1 ? "ouvrages" : "ouvrage"}
                      </span>
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="text-ink-300 group-hover:text-primary size-4 shrink-0 transition-[color,transform] duration-[--duration-base] group-hover:translate-x-1"
                    />
                  </Link>
                </li>
              ))}
            </Reveal>
          </Container>
        </section>
      )}

      <Container size="wide" className="py-16 sm:py-24">
        <SectionHeader
          eyebrow="Formats"
          title="Le même livre, la lecture qui vous convient"
          description="Une œuvre peut exister en plusieurs formats, chacun avec son prix et son mode de remise. Vous choisissez au moment de l’achat."
        />
        <Reveal as="ul" stagger={0.06} className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
          {HOME_FORMATS.map((format) => (
            <FormatNote key={format.title} {...format} />
          ))}
        </Reveal>
      </Container>

      {featured.data.length > 5 && (
        <Container size="wide" className="pb-16 sm:pb-24">
          <SectionHeader
            eyebrow="Encore"
            title="À découvrir aussi"
            href="/livres"
            linkLabel="Voir tout"
          />
          <BookGrid works={featured.data.slice(5)} />
        </Container>
      )}

      {authors.length > 0 && (
        <section className="bg-paper-100 border-border border-y">
          <Container size="wide" className="py-16 sm:py-20">
            <SectionHeader
              eyebrow="Les auteurs"
              title="Derrière chaque livre, une voix"
              href="/auteurs"
              linkLabel="Tous les auteurs"
            />
            <Reveal
              stagger={0.06}
              className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3"
            >
              {authors.slice(0, 3).map((author) => (
                <AuthorCard key={author.id} author={author} />
              ))}
            </Reveal>
          </Container>
        </section>
      )}

      <Container size="wide" className="pb-16 sm:pb-24">
        <div className="border-border bg-card relative overflow-hidden rounded-xl border p-8 sm:p-10">
          <div aria-hidden className="bg-accent absolute inset-y-0 left-0 w-0.5" />
          <div className="grid gap-8 sm:grid-cols-[auto_1fr] sm:items-center">
            <Feather aria-hidden className="text-primary size-9 shrink-0" />
            <div>
              <p className="type-label rule-accent text-muted-foreground">
                Vous publiez ?
              </p>
              <h2 className="type-h2 text-secondary mt-1">
                Ouvrez votre espace auteur ou maison d’édition
              </h2>
              <p className="text-muted-foreground mt-2 max-w-2xl text-[0.9375rem] text-pretty">
                Auteur indépendant, collectif ou maison d’édition : créez votre espace
                GeBook pour publier vos ouvrages, choisir leurs formats et suivre vos
                ventes.
              </p>
            </div>
          </div>
          <div className="mt-8">
            <Button asChild size="lg">
              <Link href="/creer-un-espace">Créer mon espace</Link>
            </Button>
          </div>
        </div>
      </Container>

      <Container size="wide" className="py-16 sm:py-24">
        <SectionHeader
          eyebrow="Comment ça marche"
          title="De la découverte à la lecture, en trois temps"
        />
        <Reveal as="ol" stagger={0.08} className="grid gap-10 md:grid-cols-3">
          {HOME_STEPS.map((step, index) => (
            <li key={step.title} className="relative">
              <span
                aria-hidden
                className="font-heading text-paper-300 block text-5xl leading-none font-semibold"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="type-h3 text-secondary mt-3">{step.title}</h3>
              <p className="text-muted-foreground mt-2 text-[0.9375rem] leading-relaxed text-pretty">
                {step.description}
              </p>
            </li>
          ))}
        </Reveal>
      </Container>

      <Container size="wide" className="pb-24">
        <div className="bg-muted border-border paper-grain relative overflow-hidden rounded-xl border px-6 py-16 text-center sm:px-14 sm:py-20">
          <div aria-hidden className="bg-accent absolute inset-x-0 top-0 h-0.5" />
          <p className="type-label rule-accent text-muted-foreground [&::before]:mx-auto">
            Créer un compte
          </p>
          <h2 className="type-h1 text-secondary mx-auto max-w-2xl">
            Vos achats, vos formats et vos commandes, réunis au même endroit.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-[1.0625rem] leading-relaxed text-pretty">
            Le compte GeBook est gratuit. Il garde la trace de vos commandes et vous
            donnera accès à votre bibliothèque numérique dès son ouverture.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/inscription">Créer mon compte</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/livres">Parcourir d’abord</Link>
            </Button>
          </div>
        </div>
      </Container>
    </>
  );
}

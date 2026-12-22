import Link from "next/link";
import { ArrowRight, BookOpen, Search, Truck, type LucideIcon } from "lucide-react";

import { BookCover } from "@/src/components/catalog/book-cover";
import { Container } from "@/src/components/layout/page-shell";
import { HeroVisual } from "@/src/components/motion/hero-visual";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@/src/components/ui/button";
import type { fetchWorks } from "@/src/lib/server/catalog";
import { formatNumber } from "@gebook/shared/utils/format";

/**
 * Hero.
 *
 * Deux colonnes sur grand écran : le discours à gauche, l'objet à droite. Le
 * texte n'est jamais posé sur le canvas — si la scène 3D ne se monte pas (petit
 * écran, mouvement réduit, WebGL absent), la colonne disparaît simplement et la
 * mise en page reste équilibrée.
 */
export function HomeHero({
  workCount,
  authorCount,
  categoryCount,
}: {
  workCount: number;
  authorCount: number;
  categoryCount: number;
}) {
  return (
    <section className="border-border paper-grain relative overflow-hidden border-b">
      {/* Halo très doux, en fond : il donne de la profondeur sans dégradé visible. */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-[-30%] right-[-10%] size-[46rem] rounded-full bg-[radial-gradient(circle,var(--accent-muted)_0%,transparent_62%)] opacity-70"
      />

      <Container
        size="wide"
        className="relative grid items-center gap-12 pt-16 pb-20 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:pt-24 lg:pb-28"
      >
        <Reveal stagger={0.1} className="max-w-2xl">
          <p className="type-label rule-accent text-muted-foreground">
            La plateforme des éditeurs africains
          </p>

          <h1 className="type-display text-secondary">
            Les livres qui racontent
            <span className="text-primary"> l’Afrique centrale</span>, dans le format qui
            vous va.
          </h1>

          <p className="type-subtitle mt-6 max-w-xl">
            GeBook réunit les éditeurs, collectifs et auteurs indépendants d’Afrique sur
            une seule librairie numérique. Romans, essais et manuels congolais et
            africains en PDF ou en papier.
          </p>

          <div className="mt-9 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/livres">
                <Search aria-hidden />
                Explorer le catalogue
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/auteurs">Rencontrer les auteurs</Link>
            </Button>
          </div>

          <dl className="border-border mt-12 flex flex-wrap gap-x-10 gap-y-4 border-t pt-6">
            <Stat value={workCount} label="ouvrages publiés" />
            <Stat value={authorCount} label="auteurs" />
            <Stat value={categoryCount} label="domaines" />
          </dl>
        </Reveal>

        <div className="relative hidden h-[30rem] lg:block">
          <HeroVisual />
        </div>
      </Container>
    </section>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="sr-only">{label}</dt>
      <dd className="flex items-baseline gap-2">
        <span className="font-heading text-secondary tnum text-2xl font-semibold">
          {formatNumber(value)}
        </span>
        <span className="type-caption">{label}</span>
      </dd>
    </div>
  );
}

/** Mise en avant éditoriale du premier ouvrage en vedette. */
export function SpotlightWork({
  work,
}: {
  work: Awaited<ReturnType<typeof fetchWorks>>["data"][number];
}) {
  return (
    <article className="group border-border bg-card relative flex flex-col gap-7 rounded-xl border p-6 sm:flex-row sm:items-center sm:p-8">
      <div className="w-44 shrink-0 sm:w-52">
        <BookCover
          title={work.title}
          authorName={work.author.penName}
          coverPath={work.coverPath}
          priority
          sizes="176px"
          className="transition-transform duration-[--duration-base] ease-[--ease-out] group-hover:-translate-y-1"
        />
      </div>

      <div className="min-w-0">
        {work.category && (
          <p className="type-label text-muted-foreground">{work.category.name}</p>
        )}
        <h3 className="type-h2 text-secondary mt-1.5">
          <Link
            href={`/livres/${work.slug}`}
            className="after:absolute after:inset-0 after:content-[''] hover:text-primary transition-colors duration-[--duration-fast]"
          >
            {work.title}
          </Link>
        </h3>
        <p className="text-muted-foreground mt-1">{work.author.penName}</p>

        {work.shortDescription && (
          <p className="text-foreground/80 mt-4 line-clamp-4 leading-relaxed text-pretty">
            {work.shortDescription}
          </p>
        )}

        <p className="text-primary mt-6 inline-flex items-center gap-1.5 text-sm font-semibold">
          Découvrir cet ouvrage
          <ArrowRight
            aria-hidden
            className="size-4 transition-transform duration-[--duration-base] group-hover:translate-x-1"
          />
        </p>
      </div>
    </article>
  );
}

export const HOME_FORMATS: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: BookOpen,
    title: "PDF",
    description:
      "La mise en page d’origine, fidèle au livre imprimé. À lire sur ordinateur ou à imprimer.",
  },
  {
    icon: Truck,
    title: "Papier",
    description:
      "Le livre imprimé, livré à l’adresse que vous indiquez au moment de la commande.",
  },
];

export function FormatNote({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <li className="border-border border-t pt-5">
      <Icon aria-hidden className="text-primary size-5" />
      <h3 className="type-h3 text-secondary mt-3">{title}</h3>
      <p className="text-muted-foreground mt-1.5 text-[0.9375rem] leading-relaxed text-pretty">
        {description}
      </p>
    </li>
  );
}

export const HOME_STEPS: { title: string; description: string }[] = [
  {
    title: "Trouvez l’ouvrage",
    description:
      "Cherchez par titre, par auteur ou par domaine. Chaque fiche indique les formats réellement disponibles et leur prix.",
  },
  {
    title: "Choisissez votre format",
    description:
      "Numérique ou papier : le prix et le mode de remise sont affichés avant la commande, sans surprise à la fin.",
  },
  {
    title: "Commandez et suivez",
    description:
      "La commande est enregistrée avec son numéro. Vous en suivez le statut à tout moment depuis « Mes commandes ».",
  },
];

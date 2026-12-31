import Link from "next/link";
import {
  BadgeCheck,
  BookOpen,
  CreditCard,
  FileText,
  Library,
  Package,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { BookCover, BookCover3D } from "@/src/components/catalog/book-cover";
import { Container } from "@/src/components/layout/page-shell";
import { SearchField } from "@/src/components/layout/search-field";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { formatPrice } from "@gebook/shared/utils/format";
import { cn } from "@gebook/shared/utils/utils";
import type { WorkDetail, WorkSummary } from "@/src/lib/server/catalog";

/*
 * Hero de l'accueil.
 *
 * Dégradé de marque, coins bas très arrondis, grande recherche blanche au
 * centre du discours, et à droite de vraies couvertures en volume.
 *
 * Les trois repères sous la recherche sont des **chiffres réels**, lus dans la
 * pagination de l'API : nombre d'ouvrages publiés, nombre d'auteurs, nombre de
 * genres actifs. Aucun n'est écrit en dur, et chacun disparaît s'il vaut zéro.
 *
 * Ce que le hero n'annonce pas : les moyens de paiement. La route qui les
 * liste (`payments/channels`) est derrière l'authentification, et les
 * opérateurs disponibles dépendent du compte marchand configuré. Nommer
 * « Mobile Money » ou « carte » ici serait une promesse que le code ne peut
 * pas vérifier.
 */
export function HomeHero({
  covers,
  workCount,
  authorCount,
  genreCount,
}: {
  /** Jusqu'à quatre couvertures réelles. Aucune n'est dupliquée pour faire nombre. */
  covers: WorkSummary[];
  workCount: number;
  authorCount: number;
  genreCount: number;
}) {
  const stack = covers.slice(0, 4);

  return (
    <section className="surface-brand surface-hero overflow-hidden">
      <Container
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-12 pb-16 lg:pt-20 lg:pb-24",
          /* Sans couverture — catalogue vide — la deuxième colonne ne reste pas
             réservée : le discours prend toute la largeur au lieu de laisser la
             moitié de l'écran vide. */
          stack.length > 0 && "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]",
        )}
      >
        {/* Le texte et la recherche d'abord : sur mobile, c'est l'ordre du DOM
            qui décide, et c'est celui qu'on veut. */}
        <div className="min-w-0 max-w-xl">
          <h1 className="type-hero">
            Nos histoires,{" "}
            <span className="text-gradient-accent">toujours à portée de main.</span>
          </h1>

          <p className="type-lead mt-5 text-pretty">
            Romans, essais, poésie, jeunesse : des voix d’ici, en numérique comme en
            papier, et une bibliothèque qui vous suit.
          </p>

          <div className="mt-8">
            <SearchField size="hero" />
          </div>

          {(workCount > 0 || authorCount > 0 || genreCount > 0) && (
            <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-4">
              <HeroStat value={workCount} singular="livre" plural="livres" />
              <HeroStat value={authorCount} singular="auteur" plural="auteurs" />
              <HeroStat value={genreCount} singular="genre" plural="genres" />
            </dl>
          )}
        </div>

        {stack.length > 0 && <HeroCovers works={stack} />}
      </Container>
    </section>
  );
}

function HeroStat({
  value,
  singular,
  plural,
}: {
  value: number;
  singular: string;
  plural: string;
}) {
  if (value <= 0) return null;

  return (
    <div>
      <dt className="sr-only">{value > 1 ? plural : singular}</dt>
      <dd className="font-heading tnum text-3xl font-extrabold text-white">
        {/* `fr-FR` : l'espace insécable des milliers, comme pour les montants. */}
        {value.toLocaleString("fr-FR")}
      </dd>
      <p className="type-secondary mt-0.5">{value > 1 ? plural : singular}</p>
    </div>
  );
}

/**
 * Les couvertures du hero.
 *
 * Sur bureau, quatre couvertures décalées en volume ; sur mobile, une rangée
 * simple qui défile. La composition s'adapte au nombre réel d'œuvres — avec une
 * seule, elle devient une couverture unique et centrée, jamais la même image
 * répétée quatre fois.
 */
function HeroCovers({ works }: { works: WorkSummary[] }) {
  return (
    <div className="relative">
      {/* Bureau : l'escalier de couvertures. */}
      {/* Trois couvertures seulement : la colonne fait un peu plus de 500 px
          dans la grille de 1240, et quatre couvertures lisibles n'y tiennent
          pas sans mordre sur le titre. La quatrième reste dans la rangée
          mobile, qui défile. */}
      <div className="hidden justify-center gap-5 lg:flex">
        {works.slice(0, 3).map((work, index) => (
          <Link
            key={work.id}
            href={`/livres/${work.slug}`}
            className="w-36 shrink-0 transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] hover:-translate-y-2 xl:w-40"
            style={{ transform: `translateY(${index % 2 === 0 ? 0 : 28}px)` }}
          >
            <BookCover3D
              title={work.title}
              authorName={work.author.penName}
              coverPath={work.coverPath}
              slug={work.slug}
              priority={index === 0}
              sizes="160px"
            />
            <span className="sr-only">{work.title}</span>
          </Link>
        ))}
      </div>

      {/* Mobile et tablette : une rangée à défilement, sans perspective — une
          couverture inclinée de 90 px de large ne se lit plus. */}
      <ul className="snap-row scrollbar-none -mx-5 flex gap-4 overflow-x-auto px-5 lg:hidden">
        {works.map((work, index) => (
          <li key={work.id} className="w-28 shrink-0 sm:w-32">
            <Link href={`/livres/${work.slug}`}>
              <BookCover
                title={work.title}
                authorName={work.author.penName}
                coverPath={work.coverPath}
                slug={work.slug}
                priority={index === 0}
                sizes="128px"
              />
              <span className="sr-only">{work.title}</span>
            </Link>
          </li>
        ))}
      </ul>

      {/*
       * Badges flottants. Les deux énoncent des règles que le code applique
       * réellement : la politique d'aperçu ouvre un extrait sans achat, et
       * aucun accès n'est ouvert avant la confirmation du paiement par le
       * prestataire. Ce ne sont pas des arguments, ce sont des faits.
       */}
      <div className="pointer-events-none absolute -top-3 -left-2 hidden lg:block">
        <Badge variant="floating">Extrait gratuit</Badge>
      </div>
      <div className="pointer-events-none absolute -right-2 -bottom-4 hidden lg:block">
        <Badge variant="floating">Accès dès le paiement confirmé</Badge>
      </div>
    </div>
  );
}

/*
 * Bandeau de quatre cartes, à cheval sur le bas du hero.
 *
 * Chacune mène à une page utile, et aucune ne promet un moyen de paiement que
 * le code ne peut pas vérifier : la quatrième ouvre la rubrique de la FAQ qui
 * traite réellement de l'achat et du paiement.
 */
const ENTRY_CARDS: {
  icon: LucideIcon;
  title: string;
  description: string;
  href: string;
}[] = [
  {
    icon: FileText,
    title: "Livres numériques",
    description: "À lire aussitôt le paiement confirmé.",
    href: "/livres?format=pdf",
  },
  {
    icon: Package,
    title: "Livres brochés",
    description: "Les éditions papier disponibles.",
    href: "/livres?format=paper",
  },
  {
    icon: BookOpen,
    title: "Extraits gratuits",
    description: "Lire les premières pages avant d’acheter.",
    href: "/livres",
  },
  {
    icon: CreditCard,
    title: "Achat et paiement",
    description: "Comment commander et régler sur GeBook.",
    href: "/faq?categorie=achat-et-paiement",
  },
];

export function HomeEntryCards() {
  return (
    <Container className="relative z-10 -mt-10 lg:-mt-14">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ENTRY_CARDS.map((card) => (
          <li key={card.href}>
            <Link
              href={card.href}
              className="card-surface card-lift flex h-full items-start gap-3 p-4"
            >
              <span className="bg-soft rounded-pill grid size-10 shrink-0 place-items-center">
                <card.icon aria-hidden className="text-ink-700 size-5" />
              </span>
              <span className="min-w-0">
                <span className="type-card text-secondary block">{card.title}</span>
                <span className="type-secondary mt-0.5 block text-pretty">
                  {card.description}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}

/**
 * « Lecture du mois » : un grand bandeau, une couverture en volume, le résumé
 * et le prix.
 *
 * Le résumé affiché est `shortDescription` quand il existe, jamais la
 * description longue tronquée au milieu d'une phrase. Le prix suit la même
 * règle que la vignette : « dès » seulement s'il y a plusieurs formats
 * disponibles.
 */
export function MonthlyRead({ work }: { work: WorkDetail | WorkSummary }) {
  const availableFormats = work.formats.filter((format) => format.isAvailable);
  const price = work.priceFrom ? formatPrice(work.priceFrom) : null;
  const summary = work.shortDescription;

  return (
    <Container>
      <div className="surface-brand rounded-banner overflow-hidden">
        <div className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-14">
          <div className="mx-auto w-40 shrink-0 sm:w-48 lg:mx-0">
            <BookCover3D
              title={work.title}
              authorName={work.author.penName}
              coverPath={work.coverPath}
              slug={work.slug}
              sizes="192px"
            />
          </div>

          <div className="min-w-0">
            <p className="type-overline">Lecture du mois</p>
            <h2 className="type-section mt-2 text-balance">{work.title}</h2>
            <p className="type-secondary mt-1">{work.author.penName}</p>

            {summary && (
              <p className="type-lead mt-4 line-clamp-4 text-pretty">{summary}</p>
            )}

            {price && (
              <p className="font-heading tnum mt-5 text-2xl font-extrabold text-white">
                {availableFormats.length > 1 && (
                  <span className="text-ink-200 text-base font-medium">dès </span>
                )}
                {price}
              </p>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href={`/livres/${work.slug}`}>Voir le livre</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Container>
  );
}

/**
 * « Comment ça marche » : trois étapes — choisir, payer, lire.
 *
 * La deuxième n'est pas une formule rassurante : c'est la règle du système. Une
 * commande ne donne accès à rien avant la confirmation du paiement par le
 * prestataire.
 */
export const HOME_STEPS: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: Library,
    title: "Choisissez",
    description:
      "Parcourez le catalogue, lisez un extrait gratuit et comparez les formats.",
  },
  {
    icon: Wallet,
    title: "Payez",
    description: "Votre commande n’est validée qu’après confirmation du paiement.",
  },
  {
    icon: BadgeCheck,
    title: "Lisez",
    description: "Chaque achat confirmé rejoint aussitôt votre bibliothèque.",
  },
];

import Link from "next/link";
import { BadgeCheck, Library, PenLine, Wallet, type LucideIcon } from "lucide-react";

import { BookCover } from "@/src/components/catalog/book-cover";
import { Container } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@gebook/shared/ui/button";
import type { WorkSummary } from "@/src/lib/server/catalog";

/**
 * Hero de l'accueil.
 *
 * Le discours à gauche, « Notre lecture du mois » à droite — et cette colonne
 * n'est pas un décor : c'est la première œuvre mise en avant par la plateforme,
 * sa vraie couverture, son vrai auteur, et un lien vers sa fiche. Sans œuvre
 * mise en avant, la colonne disparaît et le texte occupe toute la largeur,
 * plutôt que de laisser un vide à côté de lui.
 */
export function HomeHero({ spotlight }: { spotlight?: WorkSummary }) {
  return (
    <section className="border-border relative overflow-hidden border-b">
      <Container
        size="wide"
        className={
          spotlight
            ? "relative grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-14 pb-16 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] lg:pt-24 lg:pb-24"
            : "relative pt-14 pb-16 sm:pt-20 lg:pt-24 lg:pb-24"
        }
      >
        <Reveal stagger={0.1} className="max-w-2xl">
          <h1 className="type-page text-secondary text-balance">
            Des livres qui prennent le large
          </h1>

          <p className="type-lead text-muted-foreground mt-5 max-w-lg text-pretty">
            Romans, essais, poésie, jeunesse : découvrez des voix indépendantes et
            retrouvez vos livres dans votre bibliothèque.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/livres">Parcourir les livres</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/publier">Publier un livre</Link>
            </Button>
          </div>
        </Reveal>

        {spotlight && <SpotlightWork work={spotlight} />}
      </Container>
    </section>
  );
}

/**
 * « Notre lecture du mois ».
 *
 * Volontairement sobre : une couverture, un titre, un nom. La fiche de l'ouvrage
 * dit le reste, et c'est là qu'on achète — un résumé tronqué ici n'aiderait
 * personne à décider.
 */
function SpotlightWork({ work }: { work: WorkSummary }) {
  return (
    <article className="group relative">
      <p className="type-field text-muted-foreground">Notre lecture du mois</p>

      <div className="mt-4 flex items-end gap-5">
        <div className="w-32 shrink-0 sm:w-40">
          <BookCover
            title={work.title}
            authorName={work.author.penName}
            coverPath={work.coverPath}
            priority
            sizes="(max-width: 640px) 128px, 160px"
            className="transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:-translate-y-1"
          />
        </div>

        <div className="min-w-0 pb-1">
          <h2 className="type-panel text-secondary text-balance">
            <Link
              href={`/livres/${work.slug}`}
              className="after:absolute after:inset-0 after:content-[''] hover:text-primary transition-colors duration-[var(--duration-fast)]"
            >
              {work.title}
            </Link>
          </h2>
          <p className="text-muted-foreground mt-1">{work.author.penName}</p>
        </div>
      </div>
    </article>
  );
}

/**
 * « Comment fonctionne GeBook ».
 *
 * Les quatre temps du document validé, dans son texte. Le deuxième n'est pas une
 * formule rassurante : c'est la règle du système — une commande ne donne accès à
 * rien avant la confirmation du paiement par le prestataire.
 */
export const HOME_STEPS: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: Library,
    title: "Choisissez",
    description: "Parcourez le catalogue, lisez la présentation et comparez les formats.",
  },
  {
    icon: Wallet,
    title: "Payez en confiance",
    description: "Votre commande n’est validée qu’après confirmation du paiement.",
  },
  {
    icon: BadgeCheck,
    title: "Retrouvez vos livres",
    description: "Chaque achat confirmé rejoint aussitôt votre bibliothèque.",
  },
  {
    icon: PenLine,
    title: "Publiez à votre tour",
    description: "Auteurs et éditeurs déposent, vendent et suivent leurs œuvres.",
  },
];

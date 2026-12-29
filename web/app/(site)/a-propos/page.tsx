import Link from "next/link";
import type { Metadata } from "next";
import { BookOpen, Building2, PenLine, type LucideIcon } from "lucide-react";

import { Container } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@gebook/shared/ui/button";

export const metadata: Metadata = {
  title: "À propos",
  description:
    "GeBook est une plateforme indépendante. Elle n’appartient à aucune maison d’édition et accueille auteurs et éditeurs aux mêmes conditions.",
  alternates: { canonical: "/a-propos" },
};

/**
 * À propos.
 *
 * Volontairement courte, comme le document validé : une affirmation,
 * l’indépendance de la plateforme, puis ce qu’elle apporte à chacun des trois
 * publics. Rien d’autre.
 *
 * La version précédente racontait une histoire bien plus longue — « les voix
 * africaines », un calendrier de projet, quatre valeurs. Deux raisons de la
 * remplacer plutôt que de la compléter :
 *
 *   - le positionnement validé est celui d’une plateforme ouverte à tous les
 *     livres, qui n’appartient à aucune maison ; la restreindre à une aire
 *     culturelle contredisait le document ;
 *   - son bloc « Ce que nous construisons » annonçait le paiement en ligne
 *     « en cours » et la bibliothèque du lecteur « à venir », alors que l’un
 *     et l’autre sont en service. Une page qui se trompe sur l’état du
 *     produit est pire qu’une page qui n’en parle pas.
 */
const AUDIENCES: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: BookOpen,
    title: "Pour les lecteurs",
    description:
      "Un catalogue clair, des prix affichés par format et une bibliothèque personnelle toujours à portée de main.",
  },
  {
    icon: PenLine,
    title: "Pour les auteurs",
    description:
      "Un espace pour publier, fixer ses prix et comprendre ses ventes sans intermédiaire opaque.",
  },
  {
    icon: Building2,
    title: "Pour les éditeurs",
    description:
      "Un catalogue géré à plusieurs, des auteurs associés et une vision commerciale partagée.",
  },
];

export default function AboutPage() {
  return (
    <Container size="wide" className="pb-24">
      <div className="max-w-3xl pt-10 sm:pt-16">
        <h1 className="type-h1 text-secondary text-balance">
          Une plateforme ouverte à tous les livres
        </h1>
        <p className="type-subtitle mt-6 max-w-2xl">
          GeBook est une plateforme indépendante. Elle n’appartient à aucune maison
          d’édition et accueille des auteurs et des éditeurs différents, aux mêmes
          conditions.
        </p>
      </div>

      <Reveal
        as="ul"
        stagger={0.07}
        className="border-border mt-14 grid grid-cols-[minmax(0,1fr)] gap-10 border-t pt-12 md:grid-cols-3 md:gap-12"
      >
        {AUDIENCES.map(({ icon: Icon, title, description }) => (
          <li key={title}>
            <Icon aria-hidden className="text-primary size-5" />
            <h2 className="type-titre-3 text-secondary mt-4">{title}</h2>
            <p className="text-muted-foreground mt-2 text-[0.9375rem] leading-relaxed text-pretty">
              {description}
            </p>
          </li>
        ))}
      </Reveal>

      {/*
       * Deux portes, pas un argumentaire : le document ne met pas de bloc
       * d'appel sur cette page, mais la laisser sans issue obligerait à
       * repasser par le menu pour agir.
       */}
      <div className="mt-14 flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link href="/livres">Parcourir les livres</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/publier">Publier sur GeBook</Link>
        </Button>
      </div>
    </Container>
  );
}

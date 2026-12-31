import Link from "next/link";
import type { Metadata } from "next";
import { BadgeCheck, ChartColumn, type LucideIcon, Tags, Upload } from "lucide-react";

import { Container, SectionHeader } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@gebook/shared/ui/button";

/*
 * « Publier sur GeBook ».
 *
 * Page d'entrée des auteurs et des maisons d'édition, reprise de l'écran
 * « Publiez. Gardez la main. » des maquettes validées.
 *
 * Elle ne promet rien que la plateforme ne tienne : les quatre étapes décrivent
 * le parcours réellement implémenté (dépôt, prix par format, relecture par
 * l'équipe GeBook, suivi des ventes), et les deux appels à l'action pointent
 * vers des routes existantes — la création de compte et la création d'un espace
 * d'édition. Aucun lien mort, aucun chiffre commercial inventé : le document de
 * maquettes rappelle lui-même que « livres, auteurs, portraits et chiffres sont
 * des exemples ».
 */

export const metadata: Metadata = {
  title: "Publier sur GeBook",
  description:
    "GeBook accueille les auteurs indépendants comme les maisons d’édition. Déposez votre œuvre, fixez vos prix par format et suivez chaque vente.",
  alternates: { canonical: "/publier" },
};

const STEPS: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: Upload,
    title: "Déposez",
    description:
      "Renseignez l’œuvre, sa couverture et ses fichiers. Tout est enregistré au fil de l’eau.",
  },
  {
    icon: Tags,
    title: "Fixez vos prix",
    description: "Un prix par format, modifiable à tout moment depuis votre espace.",
  },
  {
    icon: BadgeCheck,
    title: "Faites valider",
    description: "L’équipe GeBook relit la fiche avant la mise en vente.",
  },
  {
    icon: ChartColumn,
    title: "Suivez vos ventes",
    description: "Exemplaires, revenus et commissions restent visibles, vente par vente.",
  },
];

const PROFILES: {
  overline: string;
  points: string[];
  cta: { href: string; label: string };
}[] = [
  {
    overline: "Vous êtes auteur",
    points: [
      "Publier sous votre nom",
      "Gérer fichiers, couvertures et prix",
      "Consulter ventes et revenus",
    ],
    cta: { href: "/inscription", label: "Devenir auteur" },
  },
  {
    overline: "Vous êtes éditeur",
    points: [
      "Présenter votre catalogue",
      "Associer vos auteurs à leurs œuvres",
      "Suivre les performances commerciales",
    ],
    cta: { href: "/creer-un-espace", label: "Inscrire ma maison" },
  },
];

export default function PublishPage() {
  return (
    <>
      {/*
       * Le titre est en `type-hero` et non en `type-page` : c'est l'un des
       * deux seuls écrans publics (avec l'accueil) auxquels le document accorde
       * le cran « Affiche », parce qu'ils ouvrent un parcours plutôt qu'ils ne
       * présentent un contenu.
       */}
      <Container size="wide">
        {/*
         * Une seule colonne, comme la maquette. Une grille à deux colonnes
         * laisserait ici une moitié d'écran vide : le document ne place aucune
         * image à droite de ce titre, et un vide de cette taille se lit comme
         * un défaut de chargement, pas comme une respiration.
         */}
        <div className="pt-10 pb-14 sm:pt-16">
          <div className="max-w-2xl">
            <p className="type-overline rule-accent text-muted-foreground">
              Publier sur GeBook
            </p>
            <h1 className="type-hero text-secondary">Publiez. Gardez la main.</h1>
            <p className="type-lead mt-5 max-w-xl">
              GeBook accueille les auteurs indépendants comme les maisons d’édition. Vous
              déposez, vous décidez du prix, vous suivez chaque vente.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/inscription">Ouvrir un compte auteur</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/creer-un-espace">Je suis éditeur</Link>
              </Button>
            </div>
          </div>
        </div>
      </Container>

      <Container size="wide" className="pb-16">
        <section className="border-border border-t pt-14">
          <SectionHeader
            overline="Du manuscrit à la vente"
            title="Quatre étapes, et rien de plus."
          />

          <Reveal
            as="ol"
            stagger={0.07}
            className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4"
          >
            {STEPS.map(({ icon: Icon, title, description }, index) => (
              <li key={title} className="border-border border-t pt-5">
                <div className="flex items-center gap-3">
                  <Icon aria-hidden className="text-primary size-5 shrink-0" />
                  {/* Le numéro d'étape est décoratif : l'ordre est déjà porté
                      par la liste ordonnée, que les lecteurs d'écran annoncent. */}
                  <span aria-hidden className="type-meta tnum">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="type-panel text-secondary mt-3">{title}</h3>
                <p className="type-secondary text-muted-foreground mt-2 text-pretty">
                  {description}
                </p>
              </li>
            ))}
          </Reveal>
        </section>
      </Container>

      <Container size="wide" className="pb-24">
        <section className="border-border grid gap-8 border-t pt-14 md:grid-cols-2 md:gap-12">
          {PROFILES.map(({ overline, points, cta }) => (
            <div key={overline} className="border-border rounded-card border p-6 sm:p-8">
              <h2 className="type-panel text-secondary">{overline}</h2>
              <ul className="mt-5 space-y-3">
                {points.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <BadgeCheck
                      aria-hidden
                      className="text-primary mt-0.5 size-4 shrink-0"
                    />
                    <span className="type-secondary">{point}</span>
                  </li>
                ))}
              </ul>
              <Button asChild className="mt-7">
                <Link href={cta.href}>{cta.label}</Link>
              </Button>
            </div>
          ))}
        </section>
      </Container>
    </>
  );
}

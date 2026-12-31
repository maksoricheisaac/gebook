import type { Metadata } from "next";
import { Check, Download, Eye, Search, Trash2 } from "lucide-react";

import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { Input, Select, Textarea } from "@gebook/shared/ui/input";
import { Panel } from "@gebook/shared/ui/panel";
import { Skeleton } from "@gebook/shared/ui/skeleton";
import {
  BookGridSkeleton,
  DeniedState,
  EmptyState,
  ErrorState,
} from "@gebook/shared/ui/states";

/*
 * Page de démonstration interne du design system.
 *
 * Elle existe pour une raison précise : vérifier les primitives côte à côte,
 * sur un seul écran, au lieu de les juger dispersées dans dix pages. Tout ce
 * qui est montré ici est inerte — aucun appel à l'API, aucune donnée réelle,
 * aucune action.
 *
 * Elle est hors du groupe `(site)` : elle n'a ni en-tête, ni pied de page, ni
 * panier, et n'apparaît dans aucune navigation. `noindex` l'exclut des moteurs,
 * et elle devra être exclue du `sitemap.ts` quand celui-ci arrivera (phase 9).
 *
 * Les textes de cette page sont des étiquettes de démonstration. Ils ne doivent
 * jamais être recopiés dans le produit.
 */

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

export default function DesignSystemPage() {
  return (
    <main className="bg-surface-alt min-h-dvh pb-24">
      <header className="surface-brand surface-hero px-0 py-16 md:py-20">
        <div className="container-site">
          <p className="type-overline">Référence interne</p>
          <h1 className="type-hero mt-3 max-w-3xl">
            Le système, <span className="text-gradient-accent">avant les pages.</span>
          </h1>
          <p className="type-lead mt-4 max-w-xl">
            Jetons, typographie, boutons, champs, cartes et états. Si une valeur n’est pas
            visible ici, elle n’a pas sa place dans un composant.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Badge variant="floating">Extrait gratuit</Badge>
            <Badge variant="floating">Accès dès le paiement confirmé</Badge>
          </div>
        </div>
      </header>

      <div className="container-site mt-section-sm md:mt-section-lg flex flex-col gap-14">
        <Section overline="Échelle" title="Typographie">
          <Panel>
            <div className="flex flex-col gap-6">
              <Specimen label="type-hero · 36 → 60 · 800">
                <p className="type-hero">Nos histoires, à portée de main</p>
              </Specimen>
              <Specimen label="type-page · 30 → 44 · 800">
                <p className="type-page">Catalogue</p>
              </Specimen>
              <Specimen label="type-section · 24 → 32 · 800">
                <p className="type-section">À découvrir</p>
              </Specimen>
              <Specimen label="type-panel · 18 → 20 · 700 · dérivé">
                <p className="type-panel">Votre commande</p>
              </Specimen>
              <Specimen label="type-card · 15 → 16 · 700">
                <p className="type-card">Le titre d’un livre sur la vignette</p>
              </Specimen>
              <Specimen label="type-lead · 17 → 19 · 400">
                <p className="type-lead">
                  Une phrase d’introduction, posée sous un titre de section.
                </p>
              </Specimen>
              <Specimen label="type-body · 16 · 400">
                <p className="type-body">
                  Le texte courant, celui des pages éditoriales et des descriptions
                  d’ouvrage.
                </p>
              </Specimen>
              <Specimen label="type-secondary · 14 · 500">
                <p className="type-secondary">
                  Le texte secondaire, et sa couleur grise qui le distingue.
                </p>
              </Specimen>
              <Specimen label="type-field · 14 · 600 · dérivé">
                <p className="type-field">Adresse électronique</p>
              </Specimen>
              <Specimen label="type-meta · 14 · 500 · chiffres alignés">
                <p className="type-meta">4 500 FCFA · 12 000 FCFA · 950 FCFA</p>
              </Specimen>
              <Specimen label="type-overline · 12 · 700 · capitales">
                <p className="type-overline">Sélection de l’équipe</p>
              </Specimen>
            </div>
          </Panel>
        </Section>

        <Section overline="Palette" title="Couleurs et rôles">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SwatchCard
              title="Dégradé de marque"
              hint="Hero, pied de page, bandeaux"
              className="surface-brand h-28"
            />
            <SwatchCard
              title="Action principale"
              hint="Acheter, payer, valider, publier"
              className="bg-primary bg-[image:var(--gradient-action)] h-28"
            />
            <SwatchCard
              title="Accent"
              hint="Recherche du hero, badges"
              className="bg-accent h-28"
            />
            <SwatchCard
              title="Bouton secondaire"
              hint="#e8eef6 sur #063a74"
              className="bg-soft h-28"
            />
            <SwatchCard
              title="Fond alterné"
              hint="#f6f8fb, une section sur deux"
              className="bg-surface-alt border-border h-28 border"
            />
            <SwatchCard title="Filet" hint="#e2e6ea" className="bg-border h-28" />
          </div>

          <Panel title="États" className="mt-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="success">Paiement confirmé</Badge>
              <Badge variant="warning">En attente</Badge>
              <Badge variant="danger">Échec</Badge>
              <Badge variant="info">Information</Badge>
              <Badge variant="neutral">Brouillon</Badge>
              <Badge variant="tag">PDF</Badge>
              <Badge variant="highlight">Gratuit</Badge>
              <Badge variant="accent">Nouveauté</Badge>
              <Badge variant="solid">Broché</Badge>
            </div>
          </Panel>
        </Section>

        <Section overline="Actions" title="Boutons">
          <Panel>
            <div className="flex flex-col gap-6">
              <Specimen label="Variantes · hauteur 44 px">
                <div className="flex flex-wrap items-center gap-3">
                  <Button>Acheter maintenant</Button>
                  <Button variant="soft">Ajouter au panier</Button>
                  <Button variant="outline">Lire un extrait</Button>
                  <Button variant="ghost">Annuler</Button>
                  <Button variant="secondary">Voir le profil</Button>
                  <Button variant="accent">Rechercher</Button>
                  <Button variant="destructive">
                    <Trash2 aria-hidden />
                    Supprimer
                  </Button>
                  <Button variant="link">Tout voir</Button>
                </div>
              </Specimen>

              <Specimen label="Tailles · 36 / 44 / 52 px">
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm">Filtrer</Button>
                  <Button>Enregistrer</Button>
                  <Button size="lg">Acheter le PDF</Button>
                </div>
              </Specimen>

              <Specimen label="Boutons ronds · rayon de pastille">
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="icon-sm" variant="soft">
                    <Eye aria-hidden />
                    <span className="sr-only">Aperçu</span>
                  </Button>
                  <Button size="icon" variant="soft">
                    <Download aria-hidden />
                    <span className="sr-only">Télécharger</span>
                  </Button>
                  <Button size="icon-lg" variant="accent">
                    <Search aria-hidden />
                    <span className="sr-only">Rechercher</span>
                  </Button>
                </div>
              </Specimen>

              <Specimen label="Attente et indisponibilité">
                <div className="flex flex-wrap items-center gap-3">
                  <Button isLoading>Paiement en cours</Button>
                  <Button disabled>Indisponible</Button>
                  <Button variant="soft" disabled>
                    Indisponible
                  </Button>
                </div>
              </Specimen>
            </div>
          </Panel>
        </Section>

        <Section overline="Saisie" title="Champs">
          <Panel>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="type-field" htmlFor="ds-email">
                  Adresse électronique
                </label>
                <Input id="ds-email" type="email" placeholder="nom@exemple.cg" />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="type-field" htmlFor="ds-format">
                  Format
                </label>
                <Select id="ds-format" defaultValue="pdf">
                  <option value="pdf">Numérique (PDF)</option>
                  <option value="paperback">Broché</option>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="type-field" htmlFor="ds-invalid">
                  Champ en erreur
                </label>
                <Input
                  id="ds-invalid"
                  aria-invalid
                  aria-describedby="ds-invalid-error"
                  defaultValue="nom@exemple"
                />
                <p id="ds-invalid-error" className="text-destructive-on-muted text-sm">
                  Cette adresse est incomplète.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="type-field" htmlFor="ds-disabled">
                  Champ désactivé
                </label>
                <Input id="ds-disabled" disabled defaultValue="Non modifiable" />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <label className="type-field" htmlFor="ds-summary">
                  Résumé
                </label>
                <Textarea id="ds-summary" placeholder="Quelques lignes…" />
              </div>
            </div>
          </Panel>
        </Section>

        <Section overline="Surfaces" title="Cartes et élévation">
          <div className="grid gap-4 md:grid-cols-3">
            <article className="card-surface card-lift p-5">
              <h3 className="type-card">Carte au survol</h3>
              <p className="type-secondary mt-1">
                Rayon 18 px, ombre douce, montée de 4 px au survol.
              </p>
            </article>
            <article className="card-surface p-5">
              <h3 className="type-card">Carte au repos</h3>
              <p className="type-secondary mt-1">
                La même carte, sans réaction au pointeur.
              </p>
            </article>
            <article className="surface-brand rounded-banner p-5">
              <h3 className="type-card">Bandeau de marque</h3>
              <p className="type-secondary mt-1">Rayon 28 px, dégradé, halos et trame.</p>
            </article>
          </div>
        </Section>

        <Section overline="Attente" title="Squelettes">
          <Panel title="Grille de livres">
            <BookGridSkeleton count={4} />
          </Panel>
          <Panel title="Formes isolées" className="mt-4">
            <div className="flex flex-wrap items-end gap-4">
              <Skeleton className="rounded-cover h-40 w-28" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="rounded-pill h-6 w-20" />
              </div>
            </div>
          </Panel>
        </Section>

        <Section overline="Issues" title="États d’une page">
          <div className="grid gap-4 lg:grid-cols-3">
            <EmptyState
              title="Aucun livre ne correspond"
              description="Essayez un autre genre, ou retirez un filtre."
            >
              <Button variant="soft" size="sm">
                Retirer les filtres
              </Button>
            </EmptyState>

            <ErrorState description="Vérifiez votre connexion, puis réessayez.">
              <Button variant="soft" size="sm">
                Réessayer
              </Button>
            </ErrorState>

            <DeniedState description="Connectez-vous pour accéder à votre bibliothèque.">
              <Button size="sm">
                <Check aria-hidden />
                Se connecter
              </Button>
            </DeniedState>
          </div>
        </Section>
      </div>
    </main>
  );
}

function Section({
  overline,
  title,
  children,
}: {
  overline: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <p className="type-overline">{overline}</p>
      <h2 className="type-section mt-2 mb-5">{title}</h2>
      {children}
    </section>
  );
}

/** Un cran de l'échelle, avec son nom de classe en clair au-dessus. */
function Specimen({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-border flex flex-col gap-2 border-b pb-5 last:border-0 last:pb-0">
      <code className="text-muted-foreground font-data text-xs">{label}</code>
      {children}
    </div>
  );
}

function SwatchCard({
  title,
  hint,
  className,
}: {
  title: string;
  hint: string;
  className?: string;
}) {
  return (
    <div className="card-surface overflow-hidden">
      <div className={className} />
      <div className="p-4">
        <p className="type-card">{title}</p>
        <p className="type-secondary mt-0.5">{hint}</p>
      </div>
    </div>
  );
}

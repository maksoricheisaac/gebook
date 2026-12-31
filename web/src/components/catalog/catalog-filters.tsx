"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";
import { Input } from "@gebook/shared/ui/input";
import { Label } from "@gebook/shared/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@gebook/shared/ui/sheet";
import type { Category } from "@gebook/shared/domain/api-types";
import { cn } from "@gebook/shared/utils/utils";

/** Un choix de facette et son décompte, quand il peut être affirmé. */
export interface FacetOption {
  value: string;
  label: string;
  /** Nombre de résultats, ou `null` quand il ne peut pas être connu sans mentir. */
  count: number | null;
}

export interface CatalogFilterState {
  q: string;
  category: string;
  format: string;
  author: string;
  priceMin: string;
  priceMax: string;
}

/**
 * Facettes du catalogue — genre, format, prix, auteur.
 *
 * Chaque choix est un **lien** et non un bouton : la facette a sa propre
 * adresse, donc elle se partage, s'indexe, répond au bouton « précédent » et
 * fonctionne même si le JavaScript n'a pas chargé. Un choix déjà actif renvoie
 * vers l'adresse sans lui : le même geste met et retire le filtre.
 *
 * Deux dispositions, comme le document validé :
 *
 *   - à partir de 1024 px, la colonne de gauche, tout déplié ;
 *   - en dessous, le genre devient une rangée horizontale de pastilles et le
 *     reste passe derrière un bouton « Filtres ». Empiler les quatre facettes
 *     au-dessus de la grille obligerait à faire défiler une page entière de
 *     cases avant d'apercevoir un seul livre.
 *
 * Le composant reste client pour deux raisons seulement, les deux portant une
 * saisie : la fourchette de prix et la recherche d'auteur, qui filtre la liste
 * déjà chargée au lieu d'un aller-retour serveur par lettre tapée.
 *
 * Les décomptes affichés viennent tous de l'API. Quand un décompte ne peut pas
 * être affirmé pour la recherche en cours, il n'est pas affiché — un nombre
 * approximatif à côté d'un filtre est pire que pas de nombre du tout.
 */
export function CatalogFilters({
  categories,
  formats,
  authors,
  current,
  hasFilters,
}: {
  categories: (Category & { count: number | null })[];
  formats: FacetOption[];
  authors: FacetOption[];
  current: CatalogFilterState;
  /** Au moins une facette ou une recherche est posée : la porte de sortie s'affiche. */
  hasFilters: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [authorQuery, setAuthorQuery] = useState("");
  const [priceMin, setPriceMin] = useState(current.priceMin);
  const [priceMax, setPriceMax] = useState(current.priceMax);
  const [panelOpen, setPanelOpen] = useState(false);

  /**
   * Adresse obtenue en changeant un paramètre. La page revient toujours à 1 :
   * sans ça, un filtre posé depuis la page 3 affiche une page vide alors que
   * des résultats existent.
   */
  const hrefWith = (changes: Record<string, string>): string => {
    const params = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(changes)) {
      if (value === "") params.delete(key);
      else params.set(key, value);
    }
    params.delete("page");

    const query = params.toString();
    return query ? `/books?${query}` : "/books";
  };

  const visibleAuthors = useMemo(() => {
    const needle = authorQuery.trim().toLocaleLowerCase("fr-FR");
    if (!needle) return authors;
    return authors.filter((author) =>
      author.label.toLocaleLowerCase("fr-FR").includes(needle),
    );
  }, [authors, authorQuery]);

  const applyPrice = () => {
    router.push(hrefWith({ priceMin: priceMin.trim(), priceMax: priceMax.trim() }));
  };

  const genres = (
    <Facet title="Genre">
      {categories.map((category) => (
        <li key={category.id}>
          <FacetLink
            href={hrefWith({
              category: current.category === category.slug ? "" : category.slug,
            })}
            active={current.category === category.slug}
            label={category.name}
            count={category.count}
          />
        </li>
      ))}
    </Facet>
  );

  const formatsFacet = (
    <Facet title="Format">
      {formats.map((format) => (
        <li key={format.value}>
          <FacetLink
            href={hrefWith({
              format: current.format === format.value ? "" : format.value,
            })}
            active={current.format === format.value}
            label={format.label}
            count={format.count}
          />
        </li>
      ))}
    </Facet>
  );

  const priceFacet = (
    <section>
      <h2 className="type-panel text-secondary">Prix</h2>

      <form
        className="mt-3 grid grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          applyPrice();
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="prix-min" className="type-secondary text-muted-foreground">
            Minimum
          </Label>
          <Input
            id="prix-min"
            name="priceMin"
            type="number"
            inputMode="numeric"
            min={0}
            step={500}
            value={priceMin}
            onChange={(event) => setPriceMin(event.target.value)}
            onBlur={applyPrice}
            placeholder="0"
          />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="prix-max" className="type-secondary text-muted-foreground">
            Maximum
          </Label>
          <Input
            id="prix-max"
            name="priceMax"
            type="number"
            inputMode="numeric"
            min={0}
            step={500}
            value={priceMax}
            onChange={(event) => setPriceMax(event.target.value)}
            onBlur={applyPrice}
            placeholder="—"
          />
        </div>

        {/* Soumission au clavier : « Entrée » dans un champ doit appliquer la
            fourchette, sans quoi le filtre semble ne rien faire. */}
        <button type="submit" className="sr-only">
          Appliquer la fourchette de prix
        </button>

        <p className="type-secondary text-muted-foreground col-span-2">En FCFA</p>
      </form>
    </section>
  );

  const authorsFacet = authors.length > 0 && (
    <section>
      <h2 className="type-panel text-secondary">Auteur</h2>

      <div className="mt-3">
        <Label htmlFor="recherche-auteur" className="sr-only">
          Chercher un auteur
        </Label>
        <Input
          id="recherche-auteur"
          type="search"
          value={authorQuery}
          onChange={(event) => setAuthorQuery(event.target.value)}
          placeholder="Chercher un auteur"
        />
      </div>

      {/*
       * `-mx-2 px-2` : les lignes débordent de huit pixels de chaque côté
       * (l'aplat de l'état actif). Sans la même marge sur la boîte de
       * défilement, elle les juge trop larges et se donne une barre
       * horizontale sous la liste — une seule des deux propriétés
       * `overflow` suffit à rendre l'autre `auto`.
       */}
      <ul className="-mx-2 mt-3 max-h-72 overflow-y-auto px-2">
        {visibleAuthors.map((author) => (
          <li key={author.value}>
            <FacetLink
              href={hrefWith({
                author: current.author === author.value ? "" : author.value,
              })}
              active={current.author === author.value}
              label={author.label}
              count={author.count}
            />
          </li>
        ))}

        {visibleAuthors.length === 0 && (
          <li className="type-secondary text-muted-foreground py-2">
            Aucun auteur ne porte ce nom.
          </li>
        )}
      </ul>
    </section>
  );

  return (
    <>
      {/*
       * La colonne suit le défilement : sur une page de vingt-quatre livres,
       * les facettes disparaissaient dès la deuxième rangée et il fallait
       * remonter toute la grille pour changer de genre.
       */}
      <aside
        aria-label="Filtres du catalogue"
        className="hidden space-y-8 lg:sticky lg:top-24 lg:block lg:self-start"
      >
        {/*
         * Pas de « Tout effacer » ici : la page en pose déjà un à côté du
         * nombre de résultats, c'est-à-dire exactement là où l'on constate que
         * la liste est restreinte. Deux portes de sortie côte à côte font
         * douter qu'elles fassent la même chose.
         */}
        {genres}
        {formatsFacet}
        {priceFacet}
        {authorsFacet}
      </aside>

      <div className="space-y-4 lg:hidden">
        {/*
         * « Filtres » sur sa propre ligne, aligné à droite, et la rangée de
         * genres pleine largeur en dessous : côte à côte, le bouton disputait
         * sa place aux pastilles et finissait par sortir de l'écran dès que les
         * genres étaient nombreux.
         */}
        <div className="flex justify-end">
          <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline">
                <SlidersHorizontal aria-hidden />
                Filtres
              </Button>
            </SheetTrigger>

            <SheetContent side="right" className="overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Filtres</SheetTitle>
              </SheetHeader>

              <div className="space-y-8 px-4 pb-8">
                {formatsFacet}
                {priceFacet}
                {authorsFacet}

                {hasFilters && (
                  <div className="border-border border-t pt-6">
                    {/* Refermer le panneau fait partie du geste : laisser la
                        liste réinitialisée derrière un volet encore ouvert
                        donne l'impression que rien ne s'est passé. */}
                    <ResetLink onNavigate={() => setPanelOpen(false)} />
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>

        <div className="flex items-center gap-3">
          {/*
           * La rangée de genres défile horizontalement plutôt que de passer à
           * la ligne : deux rangées de pastilles repoussaient la première
           * couverture hors de l'écran sur un téléphone.
           */}
          <ul className="scrollbar-none -mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 py-1">
            <li>
              <Chip href={hrefWith({ category: "" })} active={current.category === ""}>
                Tous
              </Chip>
            </li>
            {categories.map((category) => (
              <li key={category.id}>
                <Chip
                  href={hrefWith({
                    category: current.category === category.slug ? "" : category.slug,
                  })}
                  active={current.category === category.slug}
                >
                  {category.name}
                </Chip>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

/**
 * La porte de sortie des facettes.
 *
 * Elle n'existait que dans l'état vide : un visiteur qui avait posé trois
 * facettes et obtenait deux résultats devait les retirer une par une, ou
 * effacer l'adresse à la main.
 */
function ResetLink({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      href="/books"
      onClick={onNavigate}
      className="text-primary type-secondary inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline"
    >
      <RotateCcw aria-hidden className="size-3.5" />
      Tout effacer
    </Link>
  );
}

function Facet({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="type-panel text-secondary">{title}</h2>
      <ul className="mt-3">{children}</ul>
    </section>
  );
}

/**
 * Une ligne de facette : le libellé à gauche, le décompte à droite.
 *
 * `aria-pressed` plutôt qu'une simple classe : l'état actif doit s'entendre,
 * pas seulement se voir. Le lien reste un lien — il conduit à une adresse —
 * mais il se comporte en interrupteur, ce que l'attribut dit exactement.
 */
function FacetLink({
  href,
  active,
  label,
  count,
}: {
  href: string;
  active: boolean;
  label: string;
  count: number | null;
}) {
  return (
    <Link
      href={href}
      aria-pressed={active}
      className={cn(
        /* `-mx-2 px-2` : l'aplat de l'état actif déborde légèrement la colonne,
           sinon il serre le libellé contre son propre bord. La hauteur est
           celle d'un contrôle compact du système — 36 px, assez pour viser la
           ligne au doigt dans le panneau mobile. */
        "min-h-control-sm rounded-field -mx-2 flex items-center justify-between gap-3 px-2",
        "transition-colors duration-[var(--duration-fast)]",
        active
          ? "bg-soft text-soft-foreground font-semibold"
          : "text-foreground hover:bg-muted hover:text-primary",
      )}
    >
      <span className="type-secondary min-w-0 truncate">{label}</span>
      {count !== null && (
        <span className="type-secondary text-muted-foreground tnum shrink-0">
          {count}
        </span>
      )}
    </Link>
  );
}

/** Pastille de genre, sous 1024 px. */
function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-pressed={active}
      className={cn(
        "type-secondary inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-1.5 transition-colors duration-[var(--duration-fast)]",
        active
          ? "border-primary bg-primary text-primary-foreground font-semibold"
          : "border-border text-secondary hover:border-primary hover:text-primary",
      )}
    >
      {children}
    </Link>
  );
}

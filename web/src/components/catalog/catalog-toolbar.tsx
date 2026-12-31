"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { Search } from "lucide-react";

import { Select } from "@gebook/shared/ui/input";
import { Label } from "@gebook/shared/ui/label";
import { SORT_OPTIONS } from "@gebook/shared/domain/catalog-shared";
import { cn } from "@gebook/shared/utils/utils";

/*
 * Recherche et tri du catalogue.
 *
 * Les deux conservent les facettes déjà posées : chercher « Kouilou » dans un
 * genre ne doit pas rouvrir le catalogue entier, et changer le tri ne doit
 * rien effacer. C'est la raison d'être de ces composants plutôt que d'un
 * formulaire qui réécrit l'adresse de zéro — et c'est aussi pourquoi la
 * recherche de l'en-tête (`SearchField`) ne peut pas servir ici : elle repart
 * systématiquement de `/books?q=…`, ce qui est juste depuis une autre page et
 * faux une fois dans le catalogue.
 *
 * Ils sont séparés parce qu'ils ne vivent plus au même endroit : la recherche
 * est montée dans le bandeau de marque, en haut de page, où elle est la
 * première chose qu'on cherche ; le tri reste au-dessus de la grille, collé au
 * nombre de résultats qu'il réordonne.
 */

/** Adresse obtenue en changeant un paramètre, les autres conservés. */
function useCatalogHref(): (changes: Record<string, string>) => string {
  const searchParams = useSearchParams();

  return (changes) => {
    const params = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(changes)) {
      if (value === "") params.delete(key);
      else params.set(key, value);
    }
    // Une nouvelle recherche ou un nouveau tri repart de la première page :
    // sinon la page 3 d'un résultat qui n'en compte plus qu'une s'affiche vide.
    params.delete("page");

    const query = params.toString();
    return query ? `/books?${query}` : "/books";
  };
}

/**
 * Recherche du catalogue, dans le bandeau de marque.
 *
 * Même vocabulaire que la recherche du hero d'accueil — champ blanc en pastille,
 * bouton jaune — parce que c'est le même geste : le jaune de marque est la
 * seule couleur qui ressorte sur le dégradé sombre.
 */
export function CatalogSearch({
  currentQuery,
  className,
}: {
  currentQuery: string;
  className?: string;
}) {
  const router = useRouter();
  const hrefWith = useCatalogHref();
  const inputId = useId();
  const [query, setQuery] = useState(currentQuery);

  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();
        router.push(hrefWith({ q: query.trim() }));
      }}
    >
      <Label htmlFor={inputId} className="sr-only">
        Rechercher dans le catalogue
      </Label>

      <Search
        aria-hidden
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
      />

      <input
        id={inputId}
        name="q"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Titre, auteur, genre"
        className={cn(
          "bg-card rounded-pill h-14 w-full min-w-0 border border-transparent pr-32 pl-12 text-base sm:pr-36",
          "shadow-card placeholder:text-muted-foreground/70",
          "transition-[border-color,box-shadow] duration-[var(--duration-fast)]",
          "focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-[3px] focus-visible:outline-none",
        )}
      />

      <button
        type="submit"
        className={cn(
          "bg-accent text-accent-foreground rounded-pill absolute top-1.5 right-1.5 bottom-1.5",
          "px-5 text-sm font-bold whitespace-nowrap sm:px-7",
          "transition-colors duration-[var(--duration-fast)] hover:bg-accent-hover",
          "focus-visible:ring-ring/40 focus-visible:ring-[3px] focus-visible:outline-none",
        )}
      >
        Rechercher
      </button>
    </form>
  );
}

/**
 * Tri du catalogue.
 *
 * Un `<select>` natif : il s'ouvre en sélecteur plein écran sur téléphone, se
 * parcourt au clavier, et chaque valeur correspond à un ordre réellement
 * appliqué par l'API — pas un libellé décoratif.
 */
export function CatalogSort({
  currentSort,
  className,
}: {
  currentSort: string;
  className?: string;
}) {
  const router = useRouter();
  const hrefWith = useCatalogHref();
  const selectId = useId();

  return (
    <div className={cn("flex shrink-0 items-center gap-2", className)}>
      <Label htmlFor={selectId} className="type-secondary text-muted-foreground">
        Trier par
      </Label>
      <Select
        id={selectId}
        value={currentSort}
        onChange={(event) => router.push(hrefWith({ sort: event.target.value }))}
        className="w-auto"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

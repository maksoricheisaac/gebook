"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { Search } from "lucide-react";

import { Label } from "@gebook/shared/ui/label";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Recherche d'un répertoire, posée dans le bandeau de marque.
 *
 * Champ blanc en pastille, bouton jaune : le vocabulaire de la recherche du
 * hero d'accueil, parce que c'est le même geste — le jaune de marque est la
 * seule couleur qui ressorte sur le dégradé sombre.
 *
 * Les trois répertoires du site (livres, auteurs, éditeurs) en avaient chacun
 * un, écrit trois fois, et ils ne se comportaient pas pareil : deux
 * conservaient les filtres déjà posés, le troisième les effaçait en silence.
 * Celui-ci les conserve, toujours : chercher un nom dans « Roman » ne doit pas
 * rouvrir l'annuaire entier.
 *
 * La recherche vit dans l'adresse (`?q=`) : elle se partage, s'indexe et
 * répond au bouton « précédent ». `router.push` n'évite qu'un rechargement
 * complet de page.
 */
export function BannerSearch({
  action,
  label,
  placeholder,
  currentQuery,
  className,
}: {
  /** Chemin de la page courante : `/books`, `/authors`, `/publishers`. */
  action: string;
  /** Intitulé pour les lecteurs d'écran — le champ n'en porte aucun à l'écran. */
  label: string;
  placeholder: string;
  currentQuery: string;
  className?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inputId = useId();
  const [query, setQuery] = useState(currentQuery);

  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();

        const params = new URLSearchParams(searchParams.toString());
        const trimmed = query.trim();

        if (trimmed) params.set("q", trimmed);
        else params.delete("q");
        // Une nouvelle recherche repart de la première page : sinon la page 3
        // d'un résultat qui n'en compte plus qu'une s'affiche vide.
        params.delete("page");

        const next = params.toString();
        router.push(next ? `${action}?${next}` : action);
      }}
    >
      <Label htmlFor={inputId} className="sr-only">
        {label}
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
        placeholder={placeholder}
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

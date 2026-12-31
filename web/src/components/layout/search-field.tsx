"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { Search } from "lucide-react";

import { cn } from "@gebook/shared/utils/utils";

/*
 * Recherche du catalogue.
 *
 * Elle remplace l'icône de loupe de l'en-tête, qui n'était qu'un lien vers
 * `/books` : le visiteur cliquait sur une loupe et arrivait sur une liste, sans
 * champ de saisie sous le curseur.
 *
 * C'est un vrai `<form method="GET">` : il fonctionne sans JavaScript, la
 * recherche vit dans l'URL — donc partageable, indexable, compatible avec le
 * bouton « précédent » — et `router.push` ne sert qu'à éviter un rechargement
 * complet quand le JavaScript est là.
 */
export function SearchField({
  className,
  size = "default",
  autoFocus = false,
  onSubmitted,
}: {
  className?: string;
  /** `hero` : grande recherche blanche à bouton jaune, réservée à l'accueil. */
  size?: "default" | "lg" | "hero";
  autoFocus?: boolean;
  /** Permet au menu mobile de se refermer une fois la recherche lancée. */
  onSubmitted?: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inputId = useId();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");

  return (
    <form
      action="/books"
      method="get"
      role="search"
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = query.trim();
        router.push(trimmed ? `/books?q=${encodeURIComponent(trimmed)}` : "/books");
        onSubmitted?.();
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        Rechercher un livre, un auteur ou une catégorie
      </label>
      <Search
        aria-hidden
        className={cn(
          "text-muted-foreground pointer-events-none absolute top-1/2 -translate-y-1/2",
          size === "hero" ? "left-4 size-5" : "left-3",
          size === "lg" ? "size-5" : size === "default" ? "size-4" : "",
        )}
      />
      <input
        id={inputId}
        name="q"
        type="search"
        value={query}
        autoFocus={autoFocus}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Titre, auteur, genre"
        className={cn(
          "border-input bg-card w-full min-w-0 border text-base transition-[border-color,box-shadow] duration-[var(--duration-fast)]",
          "placeholder:text-muted-foreground/70",
          "focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-[3px] focus-visible:outline-none",
          size === "hero"
            ? "rounded-pill h-14 border-transparent pr-32 pl-12 shadow-card sm:pr-36"
            : size === "lg"
              ? "rounded-field h-12 pr-4 pl-11"
              : // 44 px au téléphone, comme toute commande du système ; 40 px dès
                // `sm`, où le champ de l'en-tête retrouve son dessin compact.
                "rounded-pill h-11 pr-3 pl-9 sm:h-10 md:text-sm",
        )}
      />

      {/*
       * Le bouton n'existe qu'en taille `hero`. Ailleurs, la touche Entrée
       * suffit et un bouton volerait la largeur du champ ; dans le hero, il
       * est la cible qu'on cherche du pouce, et le jaune de marque est la
       * seule couleur qui ressorte sur le dégradé sombre.
       */}
      {size === "hero" && (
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
      )}
    </form>
  );
}

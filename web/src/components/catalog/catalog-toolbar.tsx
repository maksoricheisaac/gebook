"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

import { Input, Select } from "@gebook/shared/ui/input";
import { Label } from "@gebook/shared/ui/label";
import { SORT_OPTIONS } from "@gebook/shared/domain/catalog-shared";

/**
 * Recherche et tri du catalogue.
 *
 * Les deux conservent les facettes déjà posées : chercher « Kouilou » dans un
 * genre ne doit pas rouvrir le catalogue entier, et changer le tri ne doit
 * rien effacer. C'est la raison d'être de ce composant plutôt que d'un
 * formulaire qui réécrit l'adresse de zéro.
 *
 * Le tri est un `<select>` natif : il s'ouvre en sélecteur plein écran sur
 * téléphone, se parcourt au clavier, et chaque valeur correspond à un ordre
 * réellement appliqué par l'API — pas un libellé décoratif.
 */
export function CatalogToolbar({
  currentQuery,
  currentSort,
}: {
  currentQuery: string;
  currentSort: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(currentQuery);

  const hrefWith = (changes: Record<string, string>): string => {
    const params = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(changes)) {
      if (value === "") params.delete(key);
      else params.set(key, value);
    }
    // Une nouvelle recherche ou un nouveau tri repart de la première page :
    // sinon la page 3 d'un résultat qui n'en compte plus qu'une s'affiche vide.
    params.delete("page");

    const query = params.toString();
    return query ? `/livres?${query}` : "/livres";
  };

  return (
    <div className="flex flex-col gap-4 sm:items-end">
      <form
        role="search"
        className="w-full sm:max-w-xs"
        onSubmit={(event) => {
          event.preventDefault();
          router.push(hrefWith({ q: query.trim() }));
        }}
      >
        <Label htmlFor="recherche-catalogue" className="sr-only">
          Rechercher dans le catalogue
        </Label>
        <div className="relative">
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          />
          <Input
            id="recherche-catalogue"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Titre, auteur, genre"
            className="pl-10"
          />
        </div>
      </form>

      <div className="flex items-center gap-2">
        <Label htmlFor="tri-catalogue" className="type-secondary text-muted-foreground">
          Trier par
        </Label>
        <Select
          id="tri-catalogue"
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
    </div>
  );
}

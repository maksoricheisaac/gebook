"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

import { Input } from "@gebook/shared/ui/input";
import { Label } from "@gebook/shared/ui/label";

/**
 * Recherche de l'annuaire des auteurs.
 *
 * Elle conserve le genre déjà sélectionné : chercher un nom dans « Roman » ne
 * doit pas rouvrir l'annuaire entier. C'est la seule raison pour laquelle ce
 * fragment est un composant client — la rangée de genres, elle, reste rendue
 * côté serveur.
 */
export function AuthorFilters({ currentQuery }: { currentQuery: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(currentQuery);

  return (
    <form
      role="search"
      className="w-full sm:max-w-xs"
      onSubmit={(event) => {
        event.preventDefault();

        const params = new URLSearchParams(searchParams.toString());
        const trimmed = query.trim();

        if (trimmed) params.set("q", trimmed);
        else params.delete("q");

        const next = params.toString();
        router.push(next ? `/authors?${next}` : "/authors");
      }}
    >
      <Label htmlFor="recherche-auteurs" className="sr-only">
        Chercher un nom
      </Label>
      <div className="relative">
        <Search
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
        />
        <Input
          id="recherche-auteurs"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Chercher un nom"
          className="pl-10"
        />
      </div>
    </form>
  );
}

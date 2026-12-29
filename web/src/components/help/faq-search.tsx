"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

import { Input } from "@gebook/shared/ui/input";
import { Label } from "@gebook/shared/ui/label";

/**
 * Recherche des questions fréquentes.
 *
 * Elle conserve la rubrique déjà choisie, comme la recherche de l'annuaire des
 * auteurs : chercher dans « Compte » ne doit pas rouvrir toute la FAQ. C'est la
 * seule raison pour laquelle ce fragment est un composant client — la liste des
 * rubriques et les réponses restent rendues côté serveur.
 */
export function FaqSearch({ currentQuery }: { currentQuery: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(currentQuery);

  return (
    <form
      role="search"
      className="w-full"
      onSubmit={(event) => {
        event.preventDefault();

        const params = new URLSearchParams(searchParams.toString());
        const trimmed = query.trim();

        if (trimmed) params.set("q", trimmed);
        else params.delete("q");

        const next = params.toString();
        router.push(next ? `/faq?${next}` : "/faq");
      }}
    >
      <Label htmlFor="recherche-faq" className="sr-only">
        Chercher une réponse
      </Label>
      <div className="relative">
        <Search
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
        />
        <Input
          id="recherche-faq"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Chercher une réponse"
          className="pl-10"
        />
      </div>
    </form>
  );
}

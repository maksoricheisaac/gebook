"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useId } from "react";

import { Select } from "@gebook/shared/ui/input";
import { Label } from "@gebook/shared/ui/label";
import { SORT_OPTIONS } from "@gebook/shared/domain/catalog-shared";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Tri du catalogue.
 *
 * Il reste au-dessus de la grille, collé au nombre de résultats qu'il
 * réordonne, tandis que la recherche est montée dans le bandeau de marque
 * (`BannerSearch`). Changer le tri ne doit rien effacer : c'est pour cela
 * qu'il réécrit l'adresse à partir des paramètres en place plutôt que de
 * repartir de `/books`.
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
  const searchParams = useSearchParams();
  const selectId = useId();

  const hrefWithSort = (sort: string): string => {
    const params = new URLSearchParams(searchParams.toString());

    if (sort === "") params.delete("sort");
    else params.set("sort", sort);
    // Un nouveau tri repart de la première page : sinon la page 3 d'un
    // résultat réordonné montre des livres qu'on n'a pas demandé à voir.
    params.delete("page");

    const query = params.toString();
    return query ? `/books?${query}` : "/books";
  };

  return (
    <div className={cn("flex shrink-0 items-center gap-2", className)}>
      <Label htmlFor={selectId} className="type-secondary text-muted-foreground">
        Trier par
      </Label>
      <Select
        id={selectId}
        value={currentSort}
        onChange={(event) => router.push(hrefWithSort(event.target.value))}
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

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { BookCard } from "@/src/components/catalog/book-card";
import { SectionHeader } from "@/src/components/layout/page-shell";
import { Button } from "@gebook/shared/ui/button";
import type { WorkSummary } from "@/src/lib/server/catalog";
import { cn } from "@gebook/shared/utils/utils";

/*
 * Carrousel d'ouvrages.
 *
 * Défilement natif avec accroche (`scroll-snap`), pas de bibliothèque : le
 * geste tactile, l'inertie et la molette horizontale fonctionnent déjà, et
 * chaque carte reste un lien atteignable au tabulateur. Les flèches ne sont
 * qu'un raccourci au pointeur — jamais le seul moyen d'atteindre une carte,
 * ce qui est précisément ce qui rend un carrousel inaccessible.
 *
 * Composant client pour une seule raison : savoir si l'on est en bout de
 * course, pour désactiver la flèche correspondante. Une flèche qui reste
 * active alors qu'elle ne fait plus rien est un bouton cassé.
 *
 * **Avec moins de cartes que de colonnes**, la rangée bascule en grille
 * centrée. Sans cela, trois livres sur un écran large laissaient les deux
 * tiers de la section vides, et le carrousel annonçait un contenu qui
 * n'existait pas.
 */
export function BookCarousel({
  works,
  overline,
  title,
  href,
  linkLabel,
  priorityCount = 0,
  className,
}: {
  works: WorkSummary[];
  overline?: string;
  title: string;
  href?: string;
  linkLabel?: string;
  /** Nombre de couvertures chargées en priorité (hero seulement). */
  priorityCount?: number;
  className?: string;
}) {
  const rowRef = useRef<HTMLUListElement>(null);
  const [canScrollBack, setCanScrollBack] = useState(false);
  const [canScrollForward, setCanScrollForward] = useState(false);

  /* 5 cartes sur bureau : en dessous, la rangée ne défile pas et se centre. */
  const isSparse = works.length < 5;

  const syncBounds = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;

    const max = row.scrollWidth - row.clientWidth;
    setCanScrollBack(row.scrollLeft > 4);
    setCanScrollForward(row.scrollLeft < max - 4);
  }, []);

  useEffect(() => {
    syncBounds();

    const row = rowRef.current;
    if (!row) return;

    /*
     * `ResizeObserver` en plus de `scroll` : un changement de largeur (rotation
     * du téléphone, ouverture d'un panneau) modifie les bornes sans qu'aucun
     * défilement n'ait lieu, et les flèches resteraient dans l'état précédent.
     */
    const observer = new ResizeObserver(syncBounds);
    observer.observe(row);

    return () => observer.disconnect();
  }, [syncBounds, works.length]);

  const scrollByPage = (direction: -1 | 1) => {
    const row = rowRef.current;
    if (!row) return;

    row.scrollBy({ left: direction * row.clientWidth * 0.9, behavior: "smooth" });
  };

  if (works.length === 0) {
    return null;
  }

  return (
    <section className={className}>
      <SectionHeader
        overline={overline}
        title={title}
        href={href}
        linkLabel={linkLabel}
        actions={
          isSparse ? null : (
            <div className="hidden items-center gap-2 md:flex">
              <Button
                type="button"
                variant="soft"
                size="icon-sm"
                onClick={() => scrollByPage(-1)}
                disabled={!canScrollBack}
              >
                <ChevronLeft aria-hidden className="size-4" />
                <span className="sr-only">Livres précédents</span>
              </Button>
              <Button
                type="button"
                variant="soft"
                size="icon-sm"
                onClick={() => scrollByPage(1)}
                disabled={!canScrollForward}
              >
                <ChevronRight aria-hidden className="size-4" />
                <span className="sr-only">Livres suivants</span>
              </Button>
            </div>
          )
        }
      />

      <ul
        ref={rowRef}
        onScroll={syncBounds}
        className={cn(
          isSparse
            ? // Rangée courte : on garde la largeur de carte du défilement et on
              // centre. Une grille de quatre colonnes laisserait deux petites
              // vignettes collées au bord gauche et un grand vide à droite.
              "flex flex-wrap justify-center gap-4"
            : [
                "snap-row scrollbar-none flex gap-4 overflow-x-auto",
                /*
                 * `pb-2` et `-mb-2` : l'ombre de carte et la montée de 4 px au
                 * survol débordent en bas. Sans cette marge, le conteneur les
                 * rognait, et une carte survolée paraissait coupée.
                 */
                "-mb-2 pb-2",
              ],
        )}
      >
        {works.map((work, index) => (
          <li
            key={work.id}
            className={cn(
              isSparse
                ? "w-[45%] sm:w-[31%] lg:w-[19%]"
                : // 2,2 cartes sur mobile, 3 sur tablette, 5 sur bureau.
                  "w-[45%] shrink-0 sm:w-[31%] lg:w-[19%]",
            )}
          >
            <BookCard work={work} priority={index < priorityCount} />
          </li>
        ))}
      </ul>
    </section>
  );
}

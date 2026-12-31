"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import {
  condensePages,
  pageRange,
  pageRangeLabel,
} from "@gebook/shared/domain/pagination";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Pagination des listes d'administration.
 *
 * Même langage visuel que `catalog/pagination.tsx` (numéros condensés,
 * chevrons) mais pilotée par callback plutôt que par lien : les pages admin
 * gèrent leur page courante en état client (TanStack Query), pas par URL.
 */
export function AdminPagination({
  page,
  totalPages,
  perPage,
  total,
  noun,
  feminine,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  /** Taille de page, pour la ligne de repère. */
  perPage?: number;
  /** Nombre total d'éléments, pour la ligne de repère. */
  total?: number;
  /** Nom de l'élément, au singulier : « Œuvre », « Commande »… */
  noun?: string;
  feminine?: boolean;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) {
    return null;
  }

  /*
   * « Livres 1 à 12 sur 24 » : la ligne de repère du document validé. Sans
   * elle, la barre dit sur quelle page on se trouve mais jamais ce qu'on est
   * en train de parcourir — et le total disparaît dès la deuxième page.
   */
  const label =
    perPage !== undefined && total !== undefined && noun !== undefined
      ? pageRangeLabel(pageRange(page, perPage, total), noun, { feminine })
      : null;

  return (
    <nav
      className="border-border flex flex-wrap items-center justify-center gap-x-1 gap-y-2 border-t px-4 py-4 sm:justify-between sm:gap-1.5"
      aria-label="Pages de la liste"
    >
      {label && (
        <p className="type-meta tnum order-last w-full text-center sm:order-first sm:w-auto sm:text-left">
          {label}
        </p>
      )}

      <span className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2 sm:gap-1.5">
        <Step
          disabled={page <= 1}
          label="Page précédente"
          icon={<ChevronLeft aria-hidden className="size-4" />}
          onClick={() => onPageChange(page - 1)}
        />

        <ul className="flex flex-wrap items-center justify-center gap-1">
          {condensePages(page, totalPages).map((entry, index) =>
            entry === "gap" ? (
              <li
                key={`gap-${index}`}
                aria-hidden
                className="text-ink-300 px-1 text-sm select-none"
              >
                …
              </li>
            ) : (
              <li key={entry}>
                <button
                  type="button"
                  aria-current={entry === page ? "page" : undefined}
                  aria-label={`Page ${entry}`}
                  onClick={() => onPageChange(entry)}
                  className={cn(
                    "tnum grid size-8 cursor-pointer place-items-center rounded-field text-sm transition-colors duration-[var(--duration-fast)] sm:size-9",
                    entry === page
                      ? "bg-secondary text-secondary-foreground font-semibold"
                      : "text-secondary hover:bg-muted",
                  )}
                >
                  {entry}
                </button>
              </li>
            ),
          )}
        </ul>

        <Step
          disabled={page >= totalPages}
          label="Page suivante"
          icon={<ChevronRight aria-hidden className="size-4" />}
          onClick={() => onPageChange(page + 1)}
        />
      </span>
    </nav>
  );
}

function Step({
  disabled,
  label,
  icon,
  onClick,
}: {
  disabled: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid size-8 place-items-center rounded-field transition-colors duration-[var(--duration-fast)] sm:size-9",
        disabled
          ? "text-ink-300 cursor-not-allowed"
          : "text-secondary hover:bg-muted cursor-pointer",
      )}
    >
      {icon}
    </button>
  );
}

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import {
  condensePages,
  pageRange,
  pageRangeLabel,
} from "@gebook/shared/domain/pagination";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Pagination du catalogue.
 *
 * Rendue en liens réels et non en boutons : chaque page a sa propre adresse,
 * donc elle est partageable et indexable.
 *
 * La liste des numéros est désormais **condensée**. La version précédente
 * affichait toutes les pages : avec un catalogue de cinq livres cela passait,
 * avec deux cents ouvrages la barre aurait débordé de l'écran sur mobile.
 * Ici : première, dernière, page courante et ses voisines, séparées par des
 * ellipses.
 */
export function Pagination({
  page,
  totalPages,
  perPage,
  total,
  noun,
  feminine,
  buildHref,
  className,
}: {
  page: number;
  totalPages: number;
  /** Taille de page, pour la ligne de repère. */
  perPage?: number;
  /** Nombre total d'éléments, pour la ligne de repère. */
  total?: number;
  /** Nom de l'élément au singulier : « Livre », « Commande »… */
  noun?: string;
  feminine?: boolean;
  buildHref: (page: number) => string;
  className?: string;
}) {
  if (totalPages <= 1) {
    return null;
  }

  /*
   * « Livres 1 à 12 sur 24 » : la ligne de repère du document validé. Sans
   * elle, la barre dit sur quelle page on se trouve mais jamais combien
   * d'éléments la liste contient.
   */
  const label =
    perPage !== undefined && total !== undefined && noun !== undefined
      ? pageRangeLabel(pageRange(page, perPage, total), noun, { feminine })
      : null;

  return (
    <nav
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-1 gap-y-2 pt-12 sm:gap-1.5",
        label && "sm:justify-between",
        className,
      )}
      aria-label="Pages du catalogue"
    >
      {label && (
        <p className="type-meta tnum order-last w-full text-center sm:order-first sm:w-auto sm:text-left">
          {label}
        </p>
      )}

      <span className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2 sm:gap-1.5">
        <Step
          href={buildHref(page - 1)}
          disabled={page <= 1}
          label="Page précédente"
          icon={<ChevronLeft aria-hidden className="size-4" />}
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
                <Link
                  href={buildHref(entry)}
                  aria-current={entry === page ? "page" : undefined}
                  aria-label={`Page ${entry}`}
                  className={cn(
                    "tnum grid size-11 place-items-center rounded-field text-sm transition-colors duration-[var(--duration-fast)] sm:size-10",
                    entry === page
                      ? "bg-secondary text-secondary-foreground font-semibold"
                      : "text-secondary hover:bg-muted",
                  )}
                >
                  {entry}
                </Link>
              </li>
            ),
          )}
        </ul>

        <Step
          href={buildHref(page + 1)}
          disabled={page >= totalPages}
          label="Page suivante"
          icon={<ChevronRight aria-hidden className="size-4" />}
        />
      </span>
    </nav>
  );
}

function Step({
  href,
  disabled,
  label,
  icon,
}: {
  href: string;
  disabled: boolean;
  label: string;
  icon: React.ReactNode;
}) {
  if (disabled) {
    // Un lien désactivé sort du parcours au clavier plutôt que de piéger le
    // focus sur une destination inexistante.
    return (
      <span
        aria-hidden
        className="text-ink-300 grid size-11 place-items-center rounded-field sm:size-10"
      >
        {icon}
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label={label}
      className="text-secondary hover:bg-muted grid size-11 place-items-center rounded-field transition-colors duration-[var(--duration-fast)] sm:size-10"
    >
      {icon}
    </Link>
  );
}

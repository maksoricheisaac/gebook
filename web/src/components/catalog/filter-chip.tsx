import Link from "next/link";

import { cn } from "@gebook/shared/utils/utils";

/**
 * Pastille de filtre — un genre, une rubrique.
 *
 * Un **lien**, pas un bouton : la pastille a sa propre adresse, donc elle se
 * partage, s'indexe, répond au bouton « précédent » et fonctionne sans
 * JavaScript. `aria-pressed` dit qu'elle se comporte en interrupteur, ce que
 * la seule couleur ne fait pas entendre.
 *
 * Elle était écrite deux fois — dans les facettes du catalogue et dans
 * l'annuaire des auteurs — avec deux jeux de classes voisins mais distincts.
 * Deux copies d'une pastille finissent toujours par diverger d'un pixel et
 * d'un survol.
 *
 * Hauteur : 44 px au téléphone (`min-h-control`), 36 px dès `sm`
 * (`min-h-control-sm`, la hauteur compacte du système). La pastille compacte
 * est le bon dessin pour une rangée de genres ; 36 px est en revanche une
 * cible qu'on rate du pouce, et personne ne vise à la souris.
 */
export function FilterChip({
  href,
  active,
  className,
  children,
}: {
  href: string;
  active: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-pressed={active}
      className={cn(
        "type-secondary min-h-control sm:min-h-control-sm rounded-pill inline-flex shrink-0 items-center border px-3.5 whitespace-nowrap",
        "transition-colors duration-[var(--duration-fast)]",
        active
          ? "border-primary bg-primary text-primary-foreground font-semibold"
          : "border-border text-secondary hover:border-primary hover:text-primary",
        className,
      )}
    >
      {children}
    </Link>
  );
}

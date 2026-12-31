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
 * `min-h-control-sm` : 36 px, la hauteur de contrôle compacte du système. En
 * dessous, la rangée de genres d'un téléphone n'offre plus une cible qu'on
 * atteint du pouce sans viser.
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
        "type-secondary min-h-control-sm rounded-pill inline-flex shrink-0 items-center border px-3.5 whitespace-nowrap",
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

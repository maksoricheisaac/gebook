"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActivePath, MAIN_NAVIGATION } from "./navigation";
import { cn } from "@gebook/shared/utils/utils";

/*
 * Navigation principale, sur grand écran.
 *
 * Composant client pour une seule raison : marquer le lien de la section
 * courante. C'est ce qui manquait — aucune page n'indiquait où l'on se trouvait,
 * ni visuellement ni pour un lecteur d'écran.
 *
 * Le marquage passe par `aria-current="page"`, et le soulignement doré n'est que
 * la traduction visuelle de cet attribut : les deux ne peuvent pas diverger.
 */
export function MainNav() {
  const pathname = usePathname();

  return (
    // Visibilité déjà tranchée par le parent (`hidden lg:flex` dans
    // `site-header.tsx`) — pas de classe `hidden` en double ici.
    <nav aria-label="Navigation principale" className="min-w-0">
      <ul className="flex items-center gap-1">
        {MAIN_NAVIGATION.map((item) => {
          const active = isActivePath(pathname, item.href);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex h-10 items-center rounded-field px-2.5 text-sm font-medium whitespace-nowrap",
                  "transition-colors duration-[var(--duration-fast)]",
                  "after:absolute after:inset-x-2.5 after:bottom-1.5 after:h-px after:origin-left after:scale-x-0 after:bg-accent after:transition-transform after:duration-[var(--duration-base)] after:ease-[var(--ease-out)]",
                  "hover:after:scale-x-100",
                  active
                    ? "text-secondary after:scale-x-100"
                    : "text-muted-foreground hover:text-secondary",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

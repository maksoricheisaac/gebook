"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Library, Search, UserRound, type LucideIcon } from "lucide-react";

import { cn } from "@gebook/shared/utils/utils";

/*
 * Barre de navigation basse, sur mobile.
 *
 * Quatre destinations, fixées en bas de l'écran, là où le pouce les atteint.
 * C'est la contrepartie du tiroir à hamburger retiré de l'en-tête : les mêmes
 * portes, mais visibles en permanence au lieu d'être cachées derrière un geste.
 *
 * Trois points qui la font fonctionner ou échouer :
 *
 *   1. **la zone de sécurité**. `env(safe-area-inset-bottom)` tient compte de
 *      la barre d'accueil des téléphones sans bouton physique. Sans elle, la
 *      dernière rangée de cibles passe sous cette barre et devient
 *      intouchable ;
 *   2. **44 px de cible minimum**, y compris pour l'icône seule ;
 *   3. **elle disparaît là où elle nuirait**. Dans le tunnel de paiement, une
 *      barre de navigation permanente invite à quitter une transaction en
 *      cours ; dans la liseuse, elle mange l'écran. Le masquage est fait ici,
 *      au vu du chemin, plutôt que laissé à chaque page — une page qui oublie
 *      de la masquer est un bogue silencieux.
 *
 * Elle n'est pas rendue du tout au-dessus de `md` : `hidden md:…` la laisserait
 * dans l'arbre d'accessibilité sur grand écran, où ses quatre liens feraient
 * doublon avec l'en-tête.
 */

interface BottomNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Vrai si le chemin courant appartient à cette destination. */
  matches: (pathname: string) => boolean;
}

const ITEMS: BottomNavItem[] = [
  { href: "/", label: "Accueil", icon: Home, matches: (path) => path === "/" },
  {
    href: "/livres",
    label: "Rechercher",
    icon: Search,
    matches: (path) =>
      path === "/livres" || path.startsWith("/livres/") || path === "/genres",
  },
  {
    href: "/bibliotheque",
    label: "Bibliothèque",
    icon: Library,
    matches: (path) => path === "/bibliotheque",
  },
  {
    href: "/mon-espace",
    label: "Compte",
    icon: UserRound,
    /*
     * « Compte » mène à `/mon-espace`, protégé côté serveur : un visiteur non
     * connecté y est renvoyé vers la connexion, puis ramené où il allait. Le
     * lien n'est donc pas un leurre, et la barre n'a pas à connaître l'état de
     * session — ce qui lui éviterait d'être un composant client de plus.
     */
    matches: (path) =>
      path.startsWith("/mon-espace") ||
      path.startsWith("/mes-commandes") ||
      path.startsWith("/mes-paiements") ||
      path.startsWith("/mes-telechargements"),
  },
];

/** Chemins où la barre ne doit pas apparaître. */
function isHidden(pathname: string): boolean {
  return pathname.startsWith("/paiement") || pathname.startsWith("/panier");
}

export function MobileBottomNav() {
  const pathname = usePathname();

  if (isHidden(pathname)) {
    return null;
  }

  return (
    <nav
      aria-label="Navigation principale"
      className="border-border bg-background/92 fixed inset-x-0 bottom-0 z-50 border-t backdrop-blur-md md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="grid grid-cols-4">
        {ITEMS.map((item) => {
          const active = item.matches(pathname);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2",
                  "transition-colors duration-[var(--duration-fast)]",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <item.icon aria-hidden className="size-5" />
                <span className="text-[0.6875rem] font-bold">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

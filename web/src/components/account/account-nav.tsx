"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Download,
  Landmark,
  LayoutDashboard,
  Library,
  LogOut,
  Receipt,
  Settings,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { logoutAction } from "@/src/lib/actions/auth-actions";
import { isActivePath } from "@/src/components/layout/navigation";
import { adminUrl } from "@/src/lib/shared/admin-url";
import { cn } from "@gebook/shared/utils/utils";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Vrai si l'entrée ne doit s'allumer que sur ce chemin exact. */
  exact?: boolean;
  /** Ouvre une autre application : pas de préfixe de chemin à comparer. */
  external?: boolean;
}

interface NavGroup {
  /** `null` pour le premier groupe, que la maquette laisse sans titre. */
  title: string | null;
  items: NavItem[];
}

/*
 * Groupes de la barre latérale du document validé : « (sans titre) », puis
 * « Achats », puis « Compte ».
 *
 * Une entrée du document n'y figure pas, et ne doit pas y figurer tant qu'aucune
 * route ne la porte : « Notifications », qui n'a aucun module API (tâche B3,
 * `docs/REFONTE_DESIGN_VALIDE.md` §4). L'afficher grisée ou menant à une page
 * vide reviendrait au même : un lien qui ne mène nulle part.
 *
 * « Mes téléchargements » est arrivée avec sa route (`GET /library/downloads`,
 * tâche B2), dans le même changement — jamais avant.
 */
const GROUPS: NavGroup[] = [
  {
    title: null,
    items: [
      // `exact` : sans cela, « Vue d'ensemble » resterait allumé sur
      // `/my-account/profile`, qui en est une sous-route — même correctif que
      // l'entrée « Tableau de bord » de `admin-nav.ts`.
      {
        href: "/my-account",
        label: "Vue d’ensemble",
        icon: LayoutDashboard,
        exact: true,
      },
      { href: "/library", label: "Ma bibliothèque", icon: Library },
      {
        href: "/my-downloads",
        label: "Mes téléchargements",
        icon: Download,
      },
    ],
  },
  {
    title: "Achats",
    items: [
      { href: "/my-orders", label: "Mes commandes", icon: Receipt },
      { href: "/my-payments", label: "Mes paiements", icon: Wallet },
    ],
  },
  {
    title: "Compte",
    items: [
      { href: "/my-account/profile", label: "Mon profil", icon: UserRound },
      { href: "/my-account/settings", label: "Paramètres", icon: Settings },
    ],
  },
];

/**
 * Navigation de l'espace lecteur.
 *
 * Composant client pour marquer la page courante — c'est la question à laquelle
 * l'espace précédent ne répondait jamais : on arrivait sur « Mon espace » ou
 * « Mes commandes » sans qu'aucun élément ne dise où l'on se trouvait ni ce
 * qu'on pouvait faire d'autre.
 *
 * En colonne sur grand écran, en rangée défilante sur mobile — où les titres de
 * groupe disparaissent : trois intertitres dans une bande horizontale la
 * rendraient illisible, et l'ordre des entrées suffit à la lire.
 *
 * La carte d'identité du compte ferme la colonne, comme dans le document
 * validé ; la déconnexion est séparée par un filet, puisque c'est une action de
 * sortie et non une destination.
 */
export function AccountNav({
  fullName,
  roleLabel,
  initial,
  hasTenantAccess = false,
  isAuthor = false,
}: {
  fullName: string;
  /** « Lectrice », « Lecteur » — le rôle tel que l'espace l'affiche. */
  roleLabel: string;
  initial: string;
  /** Vrai si le compte appartient à au moins un espace éditeur actif (brief §7). */
  hasTenantAccess?: boolean;
  /** Rôle global `author` — donne accès au suivi de revenus historique. */
  isAuthor?: boolean;
}) {
  const pathname = usePathname();

  const extras: NavItem[] = [
    ...(hasTenantAccess
      ? [
          {
            href: adminUrl(),
            label: "Mon espace éditeur",
            icon: Landmark,
            external: true,
          },
        ]
      : []),
    ...(isAuthor
      ? [{ href: "/author/dashboard", label: "Mes revenus d’auteur", icon: Wallet }]
      : []),
  ];

  const groups: NavGroup[] =
    extras.length > 0 ? [...GROUPS, { title: "Publication", items: extras }] : GROUPS;

  return (
    <nav
      aria-label="Navigation de mon espace"
      className={cn(
        "flex min-w-0 flex-col gap-6",
        // Marine à partir du grand écran, là où la navigation est une colonne :
        // le document validé peint les barres de navigation du fond dominant.
        // Sous ce seuil elle redevient une bande défilante posée sur la page —
        // une plaque marine haute de 48 px au-dessus du contenu ne serait plus
        // une barre latérale, juste un bandeau.
        //
        // `self-start` est ce qui rend `sticky` effectif : sans lui, l'élément
        // d'une grille s'étire sur toute la hauteur de sa rangée, et une boîte
        // aussi haute que le contenu qu'elle devrait accompagner ne colle
        // jamais. Sur une bibliothèque de cinq livres, la colonne devenait un
        // long pan de bleu nuit vide sous la carte d'identité, et la
        // navigation disparaissait vers le haut dès qu'on faisait défiler.
        "lg:bg-sidebar lg:rounded-card lg:sticky lg:top-24 lg:gap-6 lg:self-start lg:p-4",
      )}
    >
      <div className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:gap-5 lg:overflow-visible lg:px-0 lg:pb-0">
        {groups.map((group, index) => (
          <div key={group.title ?? `groupe-${index}`} className="contents lg:block">
            {group.title && (
              <p className="type-overline lg:text-ink-300 mb-2 hidden px-3 lg:block">
                {group.title}
              </p>
            )}
            <ul className="contents lg:flex lg:flex-col lg:gap-1.5">
              {group.items.map((item) => {
                const active = item.external
                  ? false
                  : item.exact
                    ? pathname === item.href
                    : isActivePath(pathname, item.href);

                return (
                  <li key={item.href} className="shrink-0 lg:shrink">
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-2.5 rounded-field px-3 text-sm font-medium whitespace-nowrap",
                        "transition-colors duration-[var(--duration-fast)]",
                        "lg:relative",
                        active
                          ? [
                              "bg-secondary text-secondary-foreground font-semibold",
                              "lg:bg-ink-700 lg:text-white",
                              "lg:before:bg-accent lg:before:absolute lg:before:inset-y-1",
                              "lg:before:left-0 lg:before:w-[3px] lg:before:rounded-full",
                            ]
                          : [
                              "text-muted-foreground hover:bg-muted hover:text-secondary",
                              "lg:text-ink-200 lg:hover:bg-ink-800 lg:hover:text-white",
                            ],
                      )}
                    >
                      <item.icon aria-hidden className="size-4 shrink-0" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="lg:border-ink-800 hidden border-t pt-5 lg:block">
        <div className="flex items-center gap-3 px-1">
          <span
            aria-hidden
            className="bg-ink-700 font-heading grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-white"
          >
            {initial}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-white">
              {fullName}
            </span>
            <span className="type-secondary text-ink-300 block">{roleLabel}</span>
          </span>
        </div>

        <form action={logoutAction} className="mt-3">
          <button
            type="submit"
            className="text-ink-200 hover:bg-ink-800 rounded-field flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3 text-sm font-medium transition-colors duration-[var(--duration-fast)] hover:text-white"
          >
            <LogOut aria-hidden className="size-4 shrink-0" />
            Se déconnecter
          </button>
        </form>
      </div>
    </nav>
  );
}

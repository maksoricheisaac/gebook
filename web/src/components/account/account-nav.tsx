"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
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
 * Deux entrées du document n'y figurent pas, et ne doivent pas y figurer tant
 * qu'aucune route ne les porte :
 *
 * - « Mes téléchargements » — aucune route de lecture (tâche B2 du plan). La
 *   donnée existe (`Download.downloadedAt`), la route non.
 * - « Notifications » — aucun module API (tâche B3). Voir
 *   `docs/REFONTE_DESIGN_VALIDE.md` §4.
 *
 * Les afficher grisées ou menant à une page vide reviendrait au même : un lien
 * qui ne mène nulle part.
 */
const GROUPS: NavGroup[] = [
  {
    title: null,
    items: [
      // `exact` : sans cela, « Vue d'ensemble » resterait allumé sur
      // `/mon-espace/profil`, qui en est une sous-route — même correctif que
      // l'entrée « Tableau de bord » de `admin-nav.ts`.
      {
        href: "/mon-espace",
        label: "Vue d’ensemble",
        icon: LayoutDashboard,
        exact: true,
      },
      { href: "/bibliotheque", label: "Ma bibliothèque", icon: Library },
    ],
  },
  {
    title: "Achats",
    items: [
      { href: "/mes-commandes", label: "Mes commandes", icon: Receipt },
      { href: "/mes-paiements", label: "Mes paiements", icon: Wallet },
    ],
  },
  {
    title: "Compte",
    items: [
      { href: "/mon-espace/profil", label: "Mon profil", icon: UserRound },
      { href: "/mon-espace/parametres", label: "Paramètres", icon: Settings },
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
      ? [{ href: "/auteur/tableau-de-bord", label: "Mes revenus d’auteur", icon: Wallet }]
      : []),
  ];

  const groups: NavGroup[] =
    extras.length > 0 ? [...GROUPS, { title: "Publication", items: extras }] : GROUPS;

  return (
    <nav
      aria-label="Navigation de mon espace"
      className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-24"
    >
      <Link
        href="/livres"
        className="text-muted-foreground hover:text-secondary hidden items-center gap-2 text-sm font-medium transition-colors duration-[--duration-fast] lg:inline-flex"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Retour à la librairie
      </Link>

      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:gap-5 lg:overflow-visible lg:px-0 lg:pb-0">
        {groups.map((group, index) => (
          <div key={group.title ?? `groupe-${index}`} className="contents lg:block">
            {group.title && (
              <p className="type-label text-muted-foreground mb-2 hidden px-3 lg:block">
                {group.title}
              </p>
            )}
            <ul className="contents lg:flex lg:flex-col lg:gap-1">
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
                        "flex min-h-11 items-center gap-2.5 rounded-control px-3 text-sm font-medium whitespace-nowrap",
                        "transition-colors duration-[--duration-fast]",
                        active
                          ? "bg-secondary text-secondary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-secondary",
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

      <div className="border-border hidden border-t pt-5 lg:block">
        <div className="flex items-center gap-3 px-1">
          <span
            aria-hidden
            className="bg-secondary text-secondary-foreground font-heading grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold"
          >
            {initial}
          </span>
          <span className="min-w-0">
            <span className="text-secondary block truncate text-sm font-semibold">
              {fullName}
            </span>
            <span className="type-caption block">{roleLabel}</span>
          </span>
        </div>

        <form action={logoutAction} className="mt-3">
          <button
            type="submit"
            className="text-muted-foreground hover:bg-destructive-muted hover:text-destructive rounded-control flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3 text-sm font-medium transition-colors duration-[--duration-fast]"
          >
            <LogOut aria-hidden className="size-4 shrink-0" />
            Se déconnecter
          </button>
        </form>
      </div>
    </nav>
  );
}

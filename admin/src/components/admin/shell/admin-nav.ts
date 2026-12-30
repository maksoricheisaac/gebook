import {
  Banknote,
  BookText,
  Coins,
  CreditCard,
  FolderTree,
  LayoutDashboard,
  ListChecks,
  Percent,
  PiggyBank,
  ReceiptText,
  Settings,
  ShieldCheck,
  Star,
  TrendingUp,
  UserRound,
  Users,
  UserSquare2,
  type LucideIcon,
} from "lucide-react";

import { useTenant } from "@/src/components/providers/tenant-provider";
import {
  adminSpaceKind,
  SPACE_LABEL,
  type AdminSpaceKind,
} from "@/src/components/admin/shell/admin-space";
import type { TenantMemberRole } from "@gebook/shared/domain/tenant-shared";

/*
 * Réexportés pour que la barre latérale et le fil d'Ariane n'aient qu'un seul
 * module à connaître. La définition, elle, vit dans `admin-space.ts` : sans
 * `useTenant`, donc lisible aussi depuis un composant serveur.
 */
export { adminSpaceKind, SPACE_LABEL, type AdminSpaceKind };

/** Aligné sur `TENANT_FINANCE_ROLES` côté API (policy RLS `sale_distributions_select`). */
export const FINANCE_ROLES: TenantMemberRole[] = ["owner", "admin", "finance"];
/** Aligné sur `TENANT_MANAGEMENT_ROLES` côté API (policy RLS `activity_logs_select`). */
const MANAGEMENT_ROLES: TenantMemberRole[] = ["owner", "admin"];

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Le tableau de bord ne doit pas s'allumer sur ses sous-sections. */
  exact?: boolean;
  /** Rôles de tenant autorisés à voir l'entrée. `undefined` : tous. */
  roles?: TenantMemberRole[];
}

export interface AdminNavSection {
  /** `null` pour la tête de liste, que le document laisse sans titre. */
  title: string | null;
  items: AdminNavItem[];
}

/**
 * Administration GeBook — alignée sur le document validé (lot 5).
 *
 * Le document donne trois groupes et non quatre : « Catalogue » (Œuvres,
 * Catégories, Auteurs et éditeurs), « Ventes » (Commandes, Paiements,
 * Commissions, Prestataires) et « Plateforme » (Utilisateurs, Journal
 * d'activité, Paramètres). Le découpage « Finance » / « Espace » introduit à
 * l'étape 4b était une proposition : il cède la place.
 *
 * Trois écarts assumés, chacun pour une raison vérifiable :
 *
 * - « Prestataires » pointe sur `/paiements`, qui ne porte que la
 *   configuration des prestataires. La **liste des paiements** du document
 *   n'existe pas : aucun contrôleur `admin/payments` (tâche B20). Garder un
 *   lien « Paiements » menant aux prestataires mentirait sur sa destination.
 * - « Utilisateurs » est absent : aucun contrôleur `admin/users` (tâche B19).
 *   Les comptes ne sont visibles que par `/auteurs` et `/team`.
 * - « Paramètres » n'est pas dans la barre : il vit dans le menu du compte,
 *   par décision de l'utilisateur (passe de design des espaces de compte).
 *
 * « Mise en avant », « Retraits », « Modèle économique » et « Équipe » sont
 * absents du document mais bien réels : ils sont rangés dans le groupe dont
 * ils relèvent plutôt que supprimés.
 */
const PLATFORM_NAV: AdminNavSection[] = [
  {
    title: null,
    items: [{ href: "/", label: "Tableau de bord", icon: LayoutDashboard, exact: true }],
  },
  {
    title: "Catalogue",
    items: [
      { href: "/oeuvres", label: "Œuvres", icon: BookText },
      { href: "/categories", label: "Catégories", icon: FolderTree },
      { href: "/auteurs", label: "Auteurs", icon: UserSquare2 },
      { href: "/mise-en-avant", label: "Mise en avant", icon: Star },
    ],
  },
  {
    title: "Ventes",
    items: [
      { href: "/commandes", label: "Commandes", icon: ReceiptText },
      { href: "/commissions", label: "Commissions", icon: Percent },
      // `CreditCard` et non `Wallet` : « Prestataires » et « Retraits » portaient
      // la même icône, ce qui les rendait indistinguables une fois la barre
      // repliée en rail — là où l'icône est la seule chose qui reste.
      { href: "/paiements", label: "Prestataires", icon: CreditCard },
      { href: "/retraits", label: "Retraits", icon: Banknote },
      { href: "/modele-economique", label: "Modèle économique", icon: Coins },
    ],
  },
  {
    title: "Plateforme",
    items: [
      { href: "/logs", label: "Journal d'activité", icon: ListChecks },
      { href: "/team", label: "Équipe", icon: Users },
    ],
  },
];

/**
 * Espace éditeur — « Éditions Rive Haute » du document validé.
 *
 * Les intitulés sont ceux du document : Vue d'ensemble, Catalogue (Œuvres,
 * Publications, Auteurs associés), Activité (Performances, Finances), Compte
 * (Paramètres).
 *
 * Deux entrées s'y ajoutent, absentes du document mais bien réelles :
 * « Équipe », qui gère les membres de l'espace quel que soit leur rôle, et
 * « Journal d'activité ». Les supprimer ferait disparaître des pages qui
 * fonctionnent ; le document ne les couvre simplement pas.
 *
 * « Performances » et « Finances » sont réservées aux rôles financiers : les
 * mêmes que ceux que la policy RLS `sale_distributions_select` laisse lire les
 * ventes. Masquer l'entrée évite de mener un membre vers une page qui lui
 * répondrait 403.
 */
const PUBLISHER_NAV: AdminNavSection[] = [
  {
    title: null,
    items: [
      {
        href: "/",
        label: "Vue d’ensemble",
        icon: LayoutDashboard,
        exact: true,
        roles: FINANCE_ROLES,
      },
    ],
  },
  {
    title: "Catalogue",
    items: [
      { href: "/oeuvres", label: "Œuvres", icon: BookText },
      { href: "/publications", label: "Publications", icon: ListChecks },
      { href: "/auteurs", label: "Auteurs associés", icon: UserSquare2 },
    ],
  },
  {
    title: "Activité",
    items: [
      {
        href: "/performances",
        label: "Performances",
        icon: TrendingUp,
        roles: FINANCE_ROLES,
      },
      { href: "/finances", label: "Finances", icon: PiggyBank, roles: FINANCE_ROLES },
    ],
  },
  {
    title: "Espace",
    items: [
      { href: "/team", label: "Équipe", icon: Users },
      {
        href: "/logs",
        label: "Journal d'activité",
        icon: ListChecks,
        roles: MANAGEMENT_ROLES,
      },
    ],
  },
];

/**
 * Espace auteur — « Mireille Okemba » du document validé.
 *
 * Le document donne : Vue d'ensemble, Publication (Mes œuvres, Nouvelle
 * œuvre), Activité (Ventes et revenus), Compte (Notifications, Mon profil,
 * Paramètres).
 *
 * « Notifications » n'y figure pas : aucun module API ne la porte (tâche B3).
 * « Vue d'ensemble », « Nouvelle œuvre » et « Ventes et revenus » arrivent aux
 * étapes 4d et 4e, avec leurs pages.
 *
 * Un auteur voit « Mes œuvres » et non « Œuvres » : la liste est la même route,
 * mais RLS ne lui rend que les siennes, et l'intitulé doit le dire.
 */
const AUTHOR_NAV: AdminNavSection[] = [
  {
    title: null,
    items: [{ href: "/", label: "Vue d’ensemble", icon: LayoutDashboard, exact: true }],
  },
  {
    title: "Publication",
    items: [{ href: "/oeuvres", label: "Mes œuvres", icon: BookText }],
  },
  {
    title: "Activité",
    items: [{ href: "/ventes", label: "Ventes et revenus", icon: Coins }],
  },
  {
    title: "Compte",
    items: [{ href: "/parametres/profil", label: "Mon profil", icon: UserRound }],
  },
];

const NAV_BY_SPACE: Record<AdminSpaceKind, AdminNavSection[]> = {
  platform: PLATFORM_NAV,
  publisher: PUBLISHER_NAV,
  author: AUTHOR_NAV,
};

/** Séparé du reste : un réglage de l'espace, pas une section qu'on visite aussi souvent. */
export const SETTINGS_NAV_ITEM: AdminNavItem = {
  href: "/parametres",
  label: "Paramètres",
  icon: Settings,
};

/**
 * Sécurité du compte, au pied de la barre comme les paramètres : on y vient
 * pour activer la double authentification ou régénérer ses codes de
 * récupération, pas en naviguant au quotidien.
 *
 * Visible pour tout le monde, y compris un membre de tenant : la page
 * elle-même n'exige aucun rôle, et la 2FA n'a pas de raison d'être réservée
 * aux administrateurs de la plateforme.
 */
export const SECURITY_NAV_ITEM: AdminNavItem = {
  href: "/securite",
  label: "Sécurité",
  icon: ShieldCheck,
};

/** Toutes les entrées connues, tous espaces confondus — pour le fil d'Ariane. */
const ALL_ITEMS: AdminNavItem[] = [
  ...Object.values(NAV_BY_SPACE).flatMap((sections) =>
    sections.flatMap((section) => section.items),
  ),
  SECURITY_NAV_ITEM,
  SETTINGS_NAV_ITEM,
];

/** Le tableau de bord ne doit pas s'allumer sur ses sous-sections. */
export function isAdminNavItemActive(pathname: string, item: AdminNavItem): boolean {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Sections visibles pour l'espace et le rôle courants — même liste quel que
 * soit l'écran (grand écran : rail complet ; petit écran : le même composant
 * rendu en panneau `Sheet` par le primitif `Sidebar`). La dupliquer aurait
 * fini par la laisser diverger entre les deux.
 */
export function useAdminNav(isPlatformAdmin: boolean): {
  space: AdminSpaceKind;
  sections: AdminNavSection[];
} {
  const { role, activeTenant } = useTenant();
  const space = adminSpaceKind(isPlatformAdmin, role, activeTenant?.tenantType ?? null);

  const sections = NAV_BY_SPACE[space]
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.roles || (role !== null && item.roles.includes(role)),
      ),
    }))
    .filter((section) => section.items.length > 0);

  return { space, sections };
}

/**
 * Fil d'Ariane de la page courante, dérivé de la **même** liste que la barre
 * latérale.
 *
 * La barre supérieure n'affichait rien d'autre qu'un bouton de repli et un
 * avatar : sur une page profonde, rien ne disait où l'on était quand la barre
 * latérale était repliée ou fermée. Le dériver ici évite une seconde liste
 * d'intitulés qui aurait divergé de la première au premier renommage.
 *
 * Les pages de détail (`/oeuvres/{id}`) héritent du fil de leur section : seule
 * la section est connue de cette liste, le titre de l'élément appartient à la
 * page.
 */
export function adminBreadcrumb(
  pathname: string,
  space: AdminSpaceKind = "platform",
): { label: string; href?: string }[] {
  const sections = NAV_BY_SPACE[space];
  const root = SPACE_LABEL[space];

  if (pathname === "/") {
    const home = sections[0]?.items.find((item) => item.href === "/");
    return [{ label: home?.label ?? root }];
  }

  const groupOf = (href: string): string | null =>
    sections.find((section) => section.items.some((item) => item.href === href))?.title ??
    null;

  // Le plus spécifique d'abord : « / » préfixe tout le reste.
  const match = (candidates: AdminNavItem[]): AdminNavItem | undefined =>
    candidates
      .filter((candidate) => candidate.href !== "/")
      .sort((a, b) => b.href.length - a.href.length)
      .find(
        (candidate) =>
          pathname === candidate.href || pathname.startsWith(`${candidate.href}/`),
      );

  /*
   * Les entrées de l'espace courant passent en premier : `/oeuvres` existe
   * dans les trois, et l'auteur y lit « Mes œuvres ». Chercher d'abord dans la
   * liste commune lui aurait servi l'intitulé d'un autre espace.
   *
   * Le repli sur la liste commune garde un fil juste pour une route que
   * l'espace ne montre pas — une page atteinte par un lien direct, par exemple.
   */
  const item = match(sections.flatMap((section) => section.items)) ?? match(ALL_ITEMS);

  if (!item) {
    return [{ label: root, href: "/" }];
  }

  const group = groupOf(item.href);

  return [
    { label: root, href: "/" },
    ...(group ? [{ label: group }] : []),
    { label: item.label, href: pathname === item.href ? undefined : item.href },
  ];
}

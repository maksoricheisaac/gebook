import {
  Banknote,
  BookText,
  Coins,
  CreditCard,
  FolderTree,
  LayoutDashboard,
  ListChecks,
  Percent,
  ReceiptText,
  Settings,
  ShieldCheck,
  Star,
  Users,
  UserSquare2,
  type LucideIcon,
} from "lucide-react";

import { useTenant } from "@/src/components/providers/tenant-provider";

/** Aligné sur `TENANT_FINANCE_ROLES` côté API (policy RLS `sale_distributions_select`). */
const FINANCE_ROLES = ["owner", "admin", "finance"];
/** Aligné sur `TENANT_MANAGEMENT_ROLES` côté API (policy RLS `activity_logs_select`). */
const MANAGEMENT_ROLES = ["owner", "admin"];

/**
 * Regroupements de contenu.
 *
 * Quatre, et non deux : « Opérations » rassemblait sept entrées allant des
 * commandes au journal d'activité en passant par les règles de commission —
 * un intitulé qui ne distinguait plus rien, et une liste qu'il fallait relire
 * en entier pour y trouver quoi que ce soit. Les quatre ci-dessous
 * correspondent à des moments de travail différents : on gère son catalogue,
 * on suit ses ventes, on règle ses finances, on administre son espace. Ce
 * sont aussi des rôles différents (voir `FINANCE_ROLES` /
 * `MANAGEMENT_ROLES`), donc des groupes qui apparaissent et disparaissent
 * ensemble plutôt qu'à moitié.
 */
type AdminNavGroup = "Catalogue" | "Ventes" | "Finance" | "Espace";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Le tableau de bord ne doit pas s'allumer sur ses sous-sections. */
  exact?: boolean;
  /** Ressource plateforme (catégories, commandes…) : invisible pour un simple membre de tenant. */
  platformOnly?: boolean;
  /** Tableau de bord de tenant : visible aussi pour owner/admin/finance, pas seulement platform_admin. */
  financeOnly?: boolean;
  /** Journal d'activité : visible aussi pour owner/admin de tenant, pas seulement platform_admin. */
  managementOnly?: boolean;
  /** `undefined` = hors groupe (le tableau de bord, affiché seul en tête). */
  group?: AdminNavGroup;
}

const ADMIN_NAV: AdminNavItem[] = [
  {
    href: "/admin",
    label: "Tableau de bord",
    icon: LayoutDashboard,
    exact: true,
    platformOnly: true,
    financeOnly: true,
  },
  { href: "/admin/oeuvres", label: "Œuvres", icon: BookText, group: "Catalogue" },
  {
    href: "/admin/mise-en-avant",
    label: "Mise en avant",
    icon: Star,
    platformOnly: true,
    group: "Catalogue",
  },
  { href: "/admin/auteurs", label: "Auteurs", icon: UserSquare2, group: "Catalogue" },
  {
    href: "/admin/categories",
    label: "Catégories",
    icon: FolderTree,
    platformOnly: true,
    group: "Catalogue",
  },
  {
    href: "/admin/commandes",
    label: "Commandes",
    icon: ReceiptText,
    platformOnly: true,
    group: "Ventes",
  },
  {
    // `CreditCard` et non `Wallet` : « Paiements » et « Retraits » portaient
    // la même icône, ce qui les rendait indistinguables une fois la barre
    // repliée en rail — là où l'icône est la seule chose qui reste.
    href: "/admin/paiements",
    label: "Paiements",
    icon: CreditCard,
    platformOnly: true,
    group: "Ventes",
  },
  {
    href: "/admin/retraits",
    label: "Retraits",
    icon: Banknote,
    platformOnly: true,
    financeOnly: true,
    group: "Ventes",
  },
  {
    href: "/admin/commissions",
    label: "Commissions",
    icon: Percent,
    platformOnly: true,
    group: "Finance",
  },
  {
    href: "/admin/modele-economique",
    label: "Modèle économique",
    icon: Coins,
    platformOnly: true,
    group: "Finance",
  },
  { href: "/admin/team", label: "Équipe", icon: Users, group: "Espace" },
  {
    href: "/admin/logs",
    label: "Journal d'activité",
    icon: ListChecks,
    platformOnly: true,
    managementOnly: true,
    group: "Espace",
  },
];

const NAV_GROUPS: AdminNavGroup[] = ["Catalogue", "Ventes", "Finance", "Espace"];

/** Séparé du reste : un réglage de l'espace, pas une section de contenu qu'on visite aussi souvent. */
export const SETTINGS_NAV_ITEM: AdminNavItem = {
  href: "/admin/parametres",
  label: "Paramètres",
  icon: Settings,
};

/**
 * Sécurité du compte, au pied de la barre comme les paramètres : on y vient
 * pour activer la double authentification ou régénérer ses codes de
 * récupération, pas en naviguant au quotidien.
 *
 * Visible pour tout le monde dans le back-office, y compris un membre de
 * tenant : la page elle-même n'exige aucun rôle (voir
 * `(securite)/admin/securite`), et la 2FA n'a pas de raison d'être réservée aux
 * administrateurs plateforme.
 */
export const SECURITY_NAV_ITEM: AdminNavItem = {
  href: "/admin/securite",
  label: "Sécurité",
  icon: ShieldCheck,
};

/** Le tableau de bord ne doit pas s'allumer sur ses sous-sections. */
export function isAdminNavItemActive(pathname: string, item: AdminNavItem): boolean {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Filtrage par rôle (plateforme vs. membre de tenant) et regroupement — même
 * liste, quel que soit l'écran (grand écran : `AdminAppSidebar` en rail
 * complet ; petit écran : le même composant, rendu en panneau `Sheet` par le
 * primitif `Sidebar` de shadcn/ui) : la dupliquer aurait fini par diverger
 * silencieusement entre les deux, comme avant le passage à `Sidebar`.
 */
export function useAdminNav(isPlatformAdmin: boolean) {
  const { role } = useTenant();
  const isFinanceRole = role !== null && FINANCE_ROLES.includes(role);
  const isManagementRole = role !== null && MANAGEMENT_ROLES.includes(role);
  const items = ADMIN_NAV.filter((item) => {
    if (!item.platformOnly) return true;
    if (isPlatformAdmin) return true;
    if (item.financeOnly && isFinanceRole) return true;
    return Boolean(item.managementOnly) && isManagementRole;
  });
  const ungroupedItems = items.filter((item) => !item.group);
  const groupedItems = NAV_GROUPS.map((name) => ({
    name,
    items: items.filter((item) => item.group === name),
  })).filter((group) => group.items.length > 0);

  return { ungroupedItems, groupedItems };
}

/**
 * Fil d'Ariane de la page courante, dérivé de la **même** liste que la barre
 * latérale.
 *
 * La barre supérieure du back-office n'affichait rien d'autre qu'un bouton de
 * repli et un avatar : sur une page profonde, rien ne disait où l'on était
 * quand la barre latérale était repliée ou fermée (mobile). Le dériver ici
 * évite une seconde liste d'intitulés qui aurait divergé de la première au
 * premier renommage.
 *
 * Les pages de détail (`/admin/oeuvres/{id}`) héritent du fil de leur section :
 * seule la section est connue de cette liste, le titre de l'élément lui-même
 * appartient à la page.
 */
export function adminBreadcrumb(pathname: string): { label: string; href?: string }[] {
  if (pathname === "/admin") {
    return [{ label: "Tableau de bord" }];
  }

  const footerItems = [SECURITY_NAV_ITEM, SETTINGS_NAV_ITEM];
  const item = [...ADMIN_NAV, ...footerItems]
    // Le plus spécifique d'abord : `/admin` préfixe tout le reste.
    .filter((candidate) => candidate.href !== "/admin")
    .sort((a, b) => b.href.length - a.href.length)
    .find(
      (candidate) =>
        pathname === candidate.href || pathname.startsWith(`${candidate.href}/`),
    );

  if (!item) {
    return [{ label: "Administration", href: "/admin" }];
  }

  return [
    { label: "Administration", href: "/admin" },
    ...(item.group ? [{ label: item.group }] : []),
    { label: item.label, href: pathname === item.href ? undefined : item.href },
  ];
}

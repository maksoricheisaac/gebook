"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";

import { LogoLink } from "@/src/components/layout/logo";
import { TenantSwitcher } from "@/src/components/layout/tenant-switcher";
import { useTenant } from "@/src/components/providers/tenant-provider";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@gebook/shared/ui/sidebar";
import {
  isAdminNavItemActive,
  SPACE_LABEL,
  useAdminNav,
} from "@/src/components/admin/shell/admin-nav";

/**
 * Barre latérale de l'administration, bâtie sur le composant `Sidebar` de
 * shadcn/ui (`sidebar-04`) — remplace l'ancienne coquille écrite à la main
 * (`AdminSidebar` + `AdminMobileNav`, encore conservés uniquement pour leur
 * logique de navigation : `useAdminNav`, `isAdminNavItemActive`,
 * `SETTINGS_NAV_ITEM`, réutilisée telle quelle ici).
 *
 * Le passage à `Sidebar` apporte, sans code supplémentaire : le panneau
 * mobile (un `Sheet`, automatique dès que l'écran passe sous `md`), la
 * persistance de l'état replié (cookie, posé par `SidebarProvider` — plus
 * fiable que le `localStorage` précédent, lisible aussi côté serveur si un
 * jour la coquille devient un composant serveur), et une bulle d'aide au
 * survol de chaque lien quand la barre est repliée en rail d'icônes.
 */
/*
 * Entrée courante.
 *
 * Le primitif shadcn peint le survol et l'état actif avec le même jeton
 * (--sidebar-accent) : sur l'aplat marine, on ne distinguait plus la page où
 * l'on se trouve d'une entrée simplement survolée. L'entrée courante reçoit
 * donc un aplat plus clair, du gras, et le filet doré de l'accent unique sur
 * son bord gauche — visible aussi quand la barre est repliée en rail, où
 * l'icône est tout ce qui reste.
 */
const ACTIVE_ITEM = [
  // Plus hautes et plus aérées que les 32 px du primitif : la barre tient
  // douze entrées au plus, et le confort de visée prime sur la densité.
  "relative h-9 px-2.5 transition-colors duration-[var(--duration-fast)]",
  "data-active:bg-ink-700 data-active:font-semibold data-active:text-white",
  "data-active:before:absolute data-active:before:inset-y-1 data-active:before:left-0",
  "data-active:before:w-[3px] data-active:before:rounded-full data-active:before:bg-accent",
].join(" ");

/** Initiales d'un nom d'espace : « Éditions Rive Haute » → « ÉR ». */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export function AdminAppSidebar({ isPlatformAdmin }: { isPlatformAdmin: boolean }) {
  const pathname = usePathname();
  const { space, sections } = useAdminNav(isPlatformAdmin);
  const { activeTenant } = useTenant();

  return (
    <Sidebar collapsible="icon">
      {/*
       * Sans filet sous le logo : la barre est d'un seul aplat marine, et un
       * trait y découpait une bande d'en-tête que le document ne dessine pas.
       */}
      <SidebarHeader className="gap-3 px-3 py-4">
        <div className="group-data-[collapsible=icon]:hidden">
          {/*
           * Variante « plaque » : le bloc-marque est en quatre couleurs et ne
           * s’inverse pas. Sur l’aplat marine, il se pose sur une plaque ivoire,
           * comme on le ferait sur un imprimé — voir `logo.tsx`.
           */}
          <LogoLink variant="plaque" className="h-7" />
        </div>

        {/*
         * Repliée, la barre n'avait plus aucune en-tête : trois pixels de bordure
         * au-dessus du premier lien, et rien pour revenir au site. La pastille
         * ci-dessous n'apparaît que dans ce mode, à la place exacte du logo.
         */}
        <Link
          href="/"
          aria-label="GeBook — retour à l’accueil"
          className="bg-paper-50 text-secondary hidden size-8 place-items-center rounded-field text-sm font-semibold group-data-[collapsible=icon]:grid"
        >
          <span aria-hidden>G</span>
        </Link>

        {/*
         * « ÉR Éditions Rive Haute / Éditeur » du document : l'espace dans
         * lequel on travaille et à quel titre, sous le bloc-marque plutôt
         * qu'au pied de la barre. C'est la première chose à savoir en
         * arrivant, et au pied elle se perdait derrière la navigation.
         *
         * Masqué en rail, où il ne resterait qu'une pastille sans intitulé.
         */}
        {activeTenant && (
          <div className="flex items-center gap-2.5 group-data-[collapsible=icon]:hidden">
            <span
              aria-hidden
              className="bg-ink-700 grid size-8 shrink-0 place-items-center rounded-field text-xs font-semibold text-white"
            >
              {initials(activeTenant.tenantName)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-white">
                {activeTenant.tenantName}
              </span>
              <span className="text-ink-300 block text-xs">{SPACE_LABEL[space]}</span>
            </span>
          </div>
        )}

        <div className="group-data-[collapsible=icon]:hidden">
          <TenantSwitcher />
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-1 px-1 py-2">
        {/*
         * Une seule boucle pour les trois espaces : la tête de liste du
         * document n'a pas de titre, les autres sections en ont un, et c'est
         * la seule différence de rendu.
         */}
        {sections.map((section, index) => (
          <SidebarGroup key={section.title ?? `section-${index}`}>
            {section.title && <SidebarGroupLabel>{section.title}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {section.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isAdminNavItemActive(pathname, item)}
                      tooltip={item.label}
                      className={ACTIVE_ITEM}
                    >
                      <Link href={item.href}>
                        <item.icon aria-hidden />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      {/*
       * Plus de pied de barre : « Paramètres » et « Sécurité » sont passés au
       * menu du compte, dans la barre supérieure. Ce sont des réglages, pas
       * des destinations de travail, et la sécurité est désormais un onglet
       * des paramètres — deux liens de moins à côtoyer la navigation.
       */}

      <SidebarRail />
    </Sidebar>
  );
}

"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";

import { LogoLink } from "@/src/components/layout/logo";
import { TenantSwitcher } from "@/src/components/layout/tenant-switcher";
import { useTenant } from "@/src/components/providers/tenant-provider";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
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
  SECURITY_NAV_ITEM,
  SETTINGS_NAV_ITEM,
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
  "relative transition-colors duration-[--duration-fast]",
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
      <SidebarHeader className="gap-3 border-b px-3 py-3">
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
          className="bg-paper-50 text-secondary hidden size-8 place-items-center rounded-md text-sm font-semibold group-data-[collapsible=icon]:grid"
        >
          <span aria-hidden>G</span>
        </Link>

        <div className="group-data-[collapsible=icon]:hidden">
          <TenantSwitcher />
        </div>
      </SidebarHeader>

      <SidebarContent>
        {/*
         * Une seule boucle pour les trois espaces : la tête de liste du
         * document n'a pas de titre, les autres sections en ont un, et c'est
         * la seule différence de rendu.
         */}
        {sections.map((section, index) => (
          <SidebarGroup key={section.title ?? `section-${index}`}>
            {section.title && <SidebarGroupLabel>{section.title}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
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

      {/* Séparé du reste : un réglage de l'espace, pas une section de
          contenu qu'on visite aussi souvent — même raison que dans
          l'ancienne barre latérale. */}
      <SidebarFooter>
        {/*
         * « ÉR Éditions Rive Haute / Éditeur » du document : au pied de la
         * barre, l'espace dans lequel on travaille et à quel titre. Masqué en
         * rail, où il ne resterait qu'une pastille sans son intitulé.
         */}
        {activeTenant && (
          <div className="flex items-center gap-2 px-2 py-1 group-data-[collapsible=icon]:hidden">
            <span
              aria-hidden
              className="bg-ink-700 grid size-8 shrink-0 place-items-center rounded-md text-xs font-semibold text-white"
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

        <SidebarMenu>
          {[SECURITY_NAV_ITEM, SETTINGS_NAV_ITEM].map((item) => (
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
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}

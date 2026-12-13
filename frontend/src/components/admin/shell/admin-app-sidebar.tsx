"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Building2 } from "lucide-react";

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
} from "@/src/components/ui/sidebar";
import {
  isAdminNavItemActive,
  SECURITY_NAV_ITEM,
  SETTINGS_NAV_ITEM,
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
export function AdminAppSidebar({ isPlatformAdmin }: { isPlatformAdmin: boolean }) {
  const pathname = usePathname();
  const { ungroupedItems, groupedItems } = useAdminNav(isPlatformAdmin);
  const { activeTenant, memberships } = useTenant();
  // `TenantSwitcher` ne s'affiche qu'à partir de deux espaces : avec un seul,
  // rien n'indiquait lequel on administrait.
  const showActiveTenantLabel = memberships.length <= 1 && activeTenant !== null;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-3 border-b px-3 py-3">
        <div className="group-data-[collapsible=icon]:hidden">
          <LogoLink variant="light" className="h-7" />
        </div>

        {/*
         * Repliée, la barre n'avait plus aucune en-tête : trois pixels de bordure
         * au-dessus du premier lien, et rien pour revenir au site. La pastille
         * ci-dessous n'apparaît que dans ce mode, à la place exacte du logo.
         */}
        <Link
          href="/"
          aria-label="GeBook — retour à l’accueil"
          className="bg-secondary text-secondary-foreground hidden size-8 place-items-center rounded-md text-sm font-semibold group-data-[collapsible=icon]:grid"
        >
          <span aria-hidden>G</span>
        </Link>

        <div className="group-data-[collapsible=icon]:hidden">
          <TenantSwitcher />
          {showActiveTenantLabel && (
            <p className="text-muted-foreground flex items-center gap-2 text-xs">
              <Building2 aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate" title={activeTenant.tenantName}>
                {activeTenant.tenantName}
              </span>
            </p>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {ungroupedItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={isAdminNavItemActive(pathname, item)}
                    tooltip={item.label}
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

        {groupedItems.map((group) => (
          <SidebarGroup key={group.name}>
            <SidebarGroupLabel>{group.name}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isAdminNavItemActive(pathname, item)}
                      tooltip={item.label}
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
        <SidebarMenu>
          {[SECURITY_NAV_ITEM, SETTINGS_NAV_ITEM].map((item) => (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton
                asChild
                isActive={isAdminNavItemActive(pathname, item)}
                tooltip={item.label}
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

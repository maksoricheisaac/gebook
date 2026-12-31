import { ArrowLeft } from "lucide-react";

import { AdminAppSidebar } from "@/src/components/admin/shell/admin-app-sidebar";
import { AdminTopbar } from "@/src/components/admin/shell/admin-topbar";
import { SidebarInset, SidebarProvider } from "@gebook/shared/ui/sidebar";
import { Toaster } from "@gebook/shared/ui/sonner";
import { TooltipProvider } from "@gebook/shared/ui/tooltip";
import { siteUrl } from "@/src/lib/shared/site-url";
import type { AdminSpaceKind } from "@/src/components/admin/shell/admin-space";
import type { CurrentUser } from "@gebook/shared/domain/auth-shared";

/**
 * Coquille du back-office : barre latérale (repliable), topbar, contenu —
 * bâtie sur `SidebarProvider`/`SidebarInset` (shadcn/ui `sidebar-04`), qui
 * prend en charge ce que cette coquille gérait auparavant à la main : l'état
 * de repli (persisté par cookie, posé par `SidebarProvider` lui-même — plus
 * fiable que le `localStorage` précédent) et le panneau mobile (un `Sheet`,
 * automatique sous `md`, qui remplace `AdminMobileNav`).
 *
 * `TooltipProvider` : requis par `SidebarMenuButton`'s `tooltip` prop (rail
 * replié), que le bloc `sidebar-04` ne fournit pas lui-même.
 */
export function AdminShell({
  user,
  isPlatformAdmin,
  space,
  children,
}: {
  user: CurrentUser;
  isPlatformAdmin: boolean;
  space: AdminSpaceKind;
  children: React.ReactNode;
}) {
  return (
    <TooltipProvider delayDuration={0}>
      <SidebarProvider>
        <AdminAppSidebar isPlatformAdmin={isPlatformAdmin} />

        <SidebarInset>
          <AdminTopbar user={user} isPlatformAdmin={isPlatformAdmin} />

          {/*
           * Blanc cassé : « fond des espaces de travail » du document. Les
           * panneaux et les tableaux sont blancs, et se détachent enfin de la
           * page — ils s’y confondaient quand les deux étaient blancs.
           */}
          <main
            id="contenu"
            className="bg-paper-50 min-w-0 flex-1 px-5 py-8 sm:px-8 lg:py-10"
          >
            <div className="mx-auto w-full max-w-6xl">
              {/*
               * « Retour à la librairie » et « Découvrir des livres » : le
               * document validé les place en tête de chaque écran des espaces
               * éditeur et auteur. Un éditeur, un auteur, c'est aussi quelqu'un
               * qui lit — et rien d'autre dans le back-office ne ramène au
               * catalogue. L'administration GeBook, elle, n'en a pas : ce n'est
               * pas la même personne au même moment.
               */}
              {space !== "platform" && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                  <a
                    href={siteUrl("/livres")}
                    className="text-muted-foreground hover:text-secondary inline-flex items-center gap-1.5 text-sm transition-colors duration-[var(--duration-fast)]"
                  >
                    <ArrowLeft aria-hidden className="size-4" />
                    Retour à la librairie
                  </a>
                  <a
                    href={siteUrl("/livres")}
                    className="text-secondary text-sm font-semibold hover:underline"
                  >
                    Découvrir des livres
                  </a>
                </div>
              )}

              {children}
            </div>
          </main>
        </SidebarInset>

        <Toaster position="top-right" richColors closeButton />
      </SidebarProvider>
    </TooltipProvider>
  );
}

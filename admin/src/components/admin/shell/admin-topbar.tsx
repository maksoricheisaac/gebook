"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { ChevronDown, Home, LogOut, Settings, UserRound } from "lucide-react";

import { adminBreadcrumb, adminSpaceKind } from "@/src/components/admin/shell/admin-nav";
import { useTenant } from "@/src/components/providers/tenant-provider";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@gebook/shared/ui/breadcrumb";
import { Separator } from "@gebook/shared/ui/separator";
import { SidebarTrigger } from "@gebook/shared/ui/sidebar";
import { logoutAction } from "@/src/lib/actions/auth-actions";
import { siteUrl } from "@/src/lib/shared/site-url";
import type { CurrentUser } from "@gebook/shared/domain/auth-shared";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Barre supérieure du back-office.
 *
 * Porte trois choses qui n'ont pas leur place dans la navigation latérale :
 * le bouton qui réduit/agrandit la barre — `SidebarTrigger` (shadcn/ui),
 * qui bascule aussi bien le rail d'icônes sur grand écran que le panneau
 * `Sheet` sur mobile, sans code spécifique ici —, le fil d'Ariane de la page
 * courante, et l'identité du compte connecté, seule sortie vers le site public
 * et la déconnexion.
 *
 * Le fil d'Ariane comble ce qui était un vide : la barre n'affichait qu'un
 * bouton et un avatar séparés par un espace vide, et une fois la barre
 * latérale repliée en rail — ou fermée, au téléphone — plus rien ne disait
 * dans quelle section on se trouvait. Il est dérivé de `ADMIN_NAV`
 * (`adminBreadcrumb()`), donc d'une seule liste d'intitulés, pas de deux.
 */
export function AdminTopbar({
  user,
  isPlatformAdmin,
}: {
  user: CurrentUser;
  isPlatformAdmin: boolean;
}) {
  const pathname = usePathname();
  const { role, activeTenant } = useTenant();
  // Le fil part de l'espace où l'on se trouve : « Éditeur » ou « Auteur »
  // plutôt que « Administration », qui ne désigne pas le même endroit.
  const trail = adminBreadcrumb(
    pathname,
    adminSpaceKind(isPlatformAdmin, role, activeTenant?.tenantType ?? null),
  );
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  const initial = user.firstName.trim().charAt(0).toUpperCase() || "?";

  return (
    <header className="border-border bg-card sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b px-5 sm:px-8">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="data-[orientation=vertical]:h-4" />
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            {/*
             * Les niveaux intermédiaires s'effacent sur petit écran : au
             * téléphone, « Administration › Ventes › Commandes » déborde, et
             * c'est la dernière étape — celle où l'on se trouve — qui compte.
             */}
            {trail.map((crumb, index) => {
              const isLast = index === trail.length - 1;
              const key = `${crumb.label}-${index}`;

              if (isLast) {
                return (
                  <BreadcrumbItem key={key} className="min-w-0">
                    <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
                  </BreadcrumbItem>
                );
              }

              return (
                <Fragment key={key}>
                  <BreadcrumbItem className="hidden sm:flex">
                    {crumb.href ? (
                      <BreadcrumbLink asChild>
                        <Link href={crumb.href}>{crumb.label}</Link>
                      </BreadcrumbLink>
                    ) : (
                      crumb.label
                    )}
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden sm:block" />
                </Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex-1" />

      <div ref={container} className="relative">
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          className={cn(
            "border-border-strong bg-card flex h-10 cursor-pointer items-center gap-2 rounded-field border pr-2 pl-1.5",
            "text-secondary text-sm font-medium transition-colors duration-[var(--duration-fast)]",
            "hover:bg-muted focus-visible:ring-ring/40 focus-visible:ring-[3px] focus-visible:outline-none",
          )}
        >
          <span
            aria-hidden
            className="bg-secondary text-secondary-foreground grid size-7 place-items-center rounded-cover text-xs font-semibold"
          >
            {initial}
          </span>
          <span className="hidden max-w-32 truncate sm:inline">{user.firstName}</span>
          <ChevronDown
            aria-hidden
            className={cn(
              "text-muted-foreground size-4 transition-transform duration-[var(--duration-fast)]",
              isOpen && "rotate-180",
            )}
          />
        </button>

        {isOpen && (
          <div
            role="menu"
            aria-label="Menu du compte"
            className="border-border bg-popover shadow-overlay absolute top-full right-0 z-50 mt-2 w-64 overflow-hidden rounded-card border"
          >
            <div className="border-border border-b px-3.5 py-3">
              <p className="text-secondary truncate text-sm font-semibold">
                {user.firstName} {user.lastName ?? ""}
              </p>
              <p className="text-muted-foreground truncate text-xs">{user.email}</p>
            </div>

            <div className="p-1.5">
              <Link
                href="/settings/profile"
                role="menuitem"
                onClick={() => setIsOpen(false)}
                className="text-secondary hover:bg-muted flex items-center gap-2.5 rounded-field px-2.5 py-2 text-sm transition-colors duration-[var(--duration-fast)]"
              >
                <UserRound aria-hidden className="text-muted-foreground size-4" />
                Mon profil
              </Link>
              {/*
               * « Paramètres » a quitté la barre latérale : c’est un réglage
               * du compte et de l’espace, pas une destination de travail, et
               * il se range donc avec le profil et la déconnexion.
               */}
              <Link
                href="/settings"
                role="menuitem"
                onClick={() => setIsOpen(false)}
                className="text-secondary hover:bg-muted flex items-center gap-2.5 rounded-field px-2.5 py-2 text-sm transition-colors duration-[var(--duration-fast)]"
              >
                <Settings aria-hidden className="text-muted-foreground size-4" />
                Paramètres
              </Link>
              {/*
               * `siteUrl()` et non "/" : depuis la séparation du back-office,
               * la racine de CETTE application est le tableau de bord. Le lien
               * ramenait donc à l'administration, jamais au site.
               */}
              <a
                href={siteUrl()}
                role="menuitem"
                className="text-secondary hover:bg-muted flex items-center gap-2.5 rounded-field px-2.5 py-2 text-sm transition-colors duration-[var(--duration-fast)]"
              >
                <Home aria-hidden className="text-muted-foreground size-4" />
                Retour au site public
              </a>
            </div>

            <form action={logoutAction} className="border-border border-t p-1.5">
              <button
                type="submit"
                role="menuitem"
                className="text-muted-foreground hover:bg-destructive-muted hover:text-destructive flex w-full cursor-pointer items-center gap-2.5 rounded-field px-2.5 py-2 text-sm transition-colors duration-[var(--duration-fast)]"
              >
                <LogOut aria-hidden className="size-4" />
                Se déconnecter
              </button>
            </form>
          </div>
        )}
      </div>
    </header>
  );
}

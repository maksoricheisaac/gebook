"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Globe, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";

import { cn } from "@gebook/shared/utils/utils";

interface SettingsTab {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Onglet réservé aux administrateurs de la plateforme. */
  platformOnly?: boolean;
}

const TABS: SettingsTab[] = [
  { href: "/parametres", label: "Espace", icon: Building2 },
  { href: "/parametres/profil", label: "Mon profil", icon: UserRound },
  { href: "/parametres/securite", label: "Sécurité", icon: ShieldCheck },
  {
    href: "/parametres/site-public",
    label: "Site public",
    icon: Globe,
    platformOnly: true,
  },
];

/**
 * Onglets des paramètres.
 *
 * Des liens et non un état local : chaque onglet a son adresse, donc il
 * survit à un rafraîchissement, se partage et s'ouvre dans un nouvel onglet
 * du navigateur. C'est aussi ce qui permet au serveur de ne préparer que les
 * données de l'onglet demandé — l'état de la double authentification n'a rien
 * à faire dans la réponse quand on vient changer le nom de l'espace.
 *
 * L'onglet « Site public » n'apparaît qu'aux administrateurs de la plateforme.
 * La décision vient du serveur, par `isPlatformAdmin` : masquer un onglet ne
 * protège rien, et la page qu'il ouvre répond elle-même 404 à qui n'y a pas
 * droit. L'onglet caché évite seulement de montrer une porte fermée.
 */
export function SettingsTabs({ isPlatformAdmin }: { isPlatformAdmin: boolean }) {
  const pathname = usePathname();
  const tabs = TABS.filter((tab) => !tab.platformOnly || isPlatformAdmin);

  return (
    <nav
      aria-label="Sections des paramètres"
      className="border-border -mt-2 mb-8 flex gap-1 overflow-x-auto border-b"
    >
      {tabs.map((tab) => {
        const active = pathname === tab.href;

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap",
              "transition-colors duration-[var(--duration-fast)]",
              active
                ? "border-secondary text-secondary font-semibold"
                : "text-muted-foreground hover:text-secondary border-transparent",
            )}
          >
            <tab.icon aria-hidden className="size-4" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

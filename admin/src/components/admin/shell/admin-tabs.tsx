"use client";

import { useId, useRef } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@gebook/shared/utils/utils";

export interface AdminTab<K extends string> {
  key: K;
  label: string;
  icon?: LucideIcon;
  /** Pastille de droite — un compte, ou un « ! » quand l'onglet demande une correction. */
  badge?: string;
  /** Teinte la pastille et le libellé : un onglet incomplet doit se voir sans être lu. */
  tone?: "default" | "warning";
}

/**
 * Onglets d'un écran de détail, pilotés par un état local.
 *
 * Distinct de `SettingsTabs`, qui est fait de liens parce que chaque section
 * des paramètres a sa propre adresse et ses propres données serveur. Ici tout
 * vient d'une seule requête — la fiche de l'œuvre — et changer d'onglet ne
 * doit ni recharger la page ni perdre un formulaire en cours de saisie.
 *
 * Clavier : les flèches déplacent le focus d'un onglet à l'autre et
 * l'activent, `Début`/`Fin` sautent aux extrémités. Seul l'onglet actif est
 * atteignable par `Tab`, comme le veut le motif ARIA — sans quoi parcourir la
 * page au clavier obligerait à traverser tous les onglets avant le contenu.
 */
export function AdminTabs<K extends string>({
  tabs,
  active,
  onChange,
  label,
  idPrefix,
}: {
  tabs: readonly AdminTab<K>[];
  active: K;
  onChange: (key: K) => void;
  /** Nom de la barre d'onglets pour les lecteurs d'écran. */
  label: string;
  /** Préfixe des `id` ; fourni par le parent pour que `aria-labelledby` du panneau corresponde. */
  idPrefix: string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const move = (from: number, delta: number): void => {
    const next = (from + delta + tabs.length) % tabs.length;
    const key = tabs[next].key;
    onChange(key);
    refs.current[key]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      /*
       * `overflow-y-hidden` en plus de `overflow-x-auto` : sans lui, le
       * débordement horizontal autorisé rend l'axe vertical « auto » lui
       * aussi, et Windows affiche une barre de défilement verticale parasite
       * à droite des onglets pour quelques pixels d'icône.
       */
      className="border-border mb-8 flex gap-1 overflow-x-auto overflow-y-hidden border-b"
    >
      {tabs.map((tab, index) => {
        const selected = tab.key === active;

        return (
          <button
            key={tab.key}
            ref={(el) => {
              refs.current[tab.key] = el;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.key}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.key}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.key)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                move(index, 1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                move(index, -1);
              } else if (event.key === "Home") {
                event.preventDefault();
                move(0, 0);
              } else if (event.key === "End") {
                event.preventDefault();
                move(tabs.length - 1, 0);
              }
            }}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap",
              "transition-colors duration-[var(--duration-fast)]",
              "focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
              selected
                ? "border-secondary text-secondary font-semibold"
                : "text-muted-foreground hover:text-secondary border-transparent",
            )}
          >
            {tab.icon && <tab.icon aria-hidden className="size-4" />}
            {tab.label}
            {tab.badge && (
              <span
                className={cn(
                  "tnum rounded-field px-1.5 py-0.5 text-[0.6875rem] leading-none font-semibold",
                  tab.tone === "warning"
                    ? "bg-destructive/10 text-destructive"
                    : "bg-paper-200 text-muted-foreground",
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Panneau associé à un onglet — monté seulement quand il est actif. */
export function AdminTabPanel({
  tabKey,
  idPrefix,
  children,
}: {
  tabKey: string;
  idPrefix: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${tabKey}`}
      aria-labelledby={`${idPrefix}-tab-${tabKey}`}
      tabIndex={0}
      className="focus-visible:ring-ring rounded-card focus-visible:ring-2 focus-visible:outline-none"
    >
      {children}
    </div>
  );
}

/** Identifiant stable pour une barre d'onglets, à passer en `idPrefix`. */
export function useTabsId(): string {
  return useId().replace(/:/g, "");
}

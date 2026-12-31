"use client";

import { BookOpen, Check, FileText, type LucideIcon } from "lucide-react";

import {
  deliveryTypeLabel,
  formatPrice,
  formatTypeLabel,
} from "@gebook/shared/utils/format";
import type { WorkFormat } from "@gebook/shared/domain/api-types";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Une ligne de choix de format, telle que le document validé la dessine.
 *
 * Partagée entre la fiche livre (`FormatSelector`) et le récapitulatif d'achat
 * (`CartRecap`) : le document montre exactement la même liste aux deux endroits,
 * et la dupliquer aurait garanti qu'elles divergent à la première retouche.
 */

const FORMAT_ICONS: Record<string, LucideIcon> = {
  pdf: FileText,
  paper: BookOpen,
};

/**
 * Ce que ce format est, en une ligne, sous son nom — comme le document validé.
 *
 * La description du support précède toujours le mode de remise : l'une dit sur
 * quoi on lira, l'autre comment on l'obtient, et c'est dans cet ordre qu'on
 * choisit. Le nombre de pages n'apparaît que sur l'imprimé et seulement s'il
 * est renseigné : annoncer « 0 pages » serait pire que de ne rien dire.
 */
export function describeFormat(
  format: WorkFormat,
  pageCount: number | null | undefined,
): string {
  const parts: string[] = [];

  if (format.formatType === "pdf") {
    parts.push("Mise en page fixe, à lire sur écran");
  }
  if (format.formatType === "paper" && pageCount) {
    parts.push(`${pageCount} pages`);
  }

  parts.push(deliveryTypeLabel(format.deliveryType));

  return parts.join(" · ");
}

export function FormatOption({
  format,
  isSelected,
  inputId,
  name,
  onSelect,
  pageCount,
  disabled = false,
}: {
  format: WorkFormat;
  isSelected: boolean;
  inputId: string;
  /** Nom du champ : la fiche livre poste ce choix, le récapitulatif non. */
  name: string;
  onSelect: () => void;
  pageCount?: number | null;
  disabled?: boolean;
}) {
  return (
    <label
      htmlFor={inputId}
      className={cn(
        "relative flex items-center gap-4 rounded-lg border p-4",
        "transition-[border-color,background-color] duration-[var(--duration-fast)]",
        "has-focus-visible:ring-ring/40 has-focus-visible:ring-[3px]",
        disabled ? "cursor-wait opacity-60" : "cursor-pointer",
        isSelected
          ? "border-primary bg-primary/[0.04]"
          : "border-border hover:border-border-strong hover:bg-paper-100/60",
      )}
    >
      <input
        id={inputId}
        type="radio"
        name={name}
        value={format.id}
        checked={isSelected}
        disabled={disabled}
        onChange={onSelect}
        className="sr-only"
      />

      {/* Pastille dessinée : le radio natif ignore nos couleurs, mais il reste
          dans le DOM et porte le focus et l'état coché. */}
      <span
        aria-hidden
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors duration-[var(--duration-fast)]",
          isSelected ? "border-primary bg-primary" : "border-border-strong",
        )}
      >
        {isSelected && <Check className="size-3 text-white" strokeWidth={3.5} />}
      </span>

      <FormatIcon format={format} isSelected={isSelected} />

      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-secondary text-[0.9375rem] font-semibold">
          {format.label ?? formatTypeLabel(format.formatType)}
        </span>
        <span className="type-secondary">{describeFormat(format, pageCount)}</span>
      </span>

      <span className="text-secondary tnum text-base font-semibold whitespace-nowrap">
        {formatPrice(format.price)}
      </span>
    </label>
  );
}

function FormatIcon({ format, isSelected }: { format: WorkFormat; isSelected: boolean }) {
  const Icon = FORMAT_ICONS[format.formatType] ?? BookOpen;
  return (
    <Icon
      aria-hidden
      className={cn(
        "size-5 shrink-0",
        isSelected ? "text-primary" : "text-muted-foreground",
      )}
    />
  );
}

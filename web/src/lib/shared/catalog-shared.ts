/** Constantes et helpers isomorphes du catalogue (importables côté client). */

export const FORMAT_OPTIONS = [
  { value: "pdf", label: "PDF" },
  { value: "paper", label: "Papier" },
] as const;

export type FormatType = (typeof FORMAT_OPTIONS)[number]["value"];

export function isFormatType(value: string): value is FormatType {
  return FORMAT_OPTIONS.some((option) => option.value === value);
}

/** Initiales servant de vignette tant qu'aucune photo d'auteur n'est téléversée. */
export function authorInitials(penName: string): string {
  return penName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

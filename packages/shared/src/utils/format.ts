/**
 * Formatage des valeurs affichées, en français.
 *
 * Les prix arrivent de l'API sous forme de chaînes décimales (`"5000.00"`) : Prisma
 * expose les `Decimal` ainsi pour qu'aucun arrondi de nombre flottant ne s'introduise
 * entre la base et l'écran. La conversion en nombre n'a lieu qu'ici, au moment de
 * l'affichage, et jamais dans un calcul.
 */

const LOCALE = "fr-FR";

/**
 * Prix en francs CFA. Le franc CFA n'a pas de subdivision d'usage : on n'affiche
 * donc aucune décimale, et le symbole reste « FCFA », comme sur toute la maquette.
 */
export function formatPrice(amount: string | number): string {
  const value = typeof amount === "string" ? Number(amount) : amount;

  if (!Number.isFinite(value)) {
    return "—";
  }

  return `${new Intl.NumberFormat(LOCALE, {
    maximumFractionDigits: 0,
  }).format(value)} FCFA`;
}

/** Date longue : « 15 mars 2024 ». */
export function formatDate(date: string | Date): string {
  const value = typeof date === "string" ? new Date(date) : date;

  if (Number.isNaN(value.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(LOCALE, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(value);
}

/** Date et heure, pour les historiques de commande et les journaux. */
export function formatDateTime(date: string | Date): string {
  const value = typeof date === "string" ? new Date(date) : date;

  if (Number.isNaN(value.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: "long",
    timeStyle: "short",
  }).format(value);
}

/** Nombre entier lisible : « 1 248 ». */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat(LOCALE).format(value);
}

/**
 * Taille d'un fichier, telle que le document validé l'écrit : « 2,4 Mo »,
 * « 38 Mo ».
 *
 * Unités décimales (1 Mo = 1 000 Ko), celles qu'emploient les systèmes
 * d'exploitation et les opérateurs : annoncer 1 024 à un lecteur ne lui
 * apprendrait rien et ne correspondrait pas à ce que son téléphone affichera.
 *
 * Une décimale en dessous de 10 Mo, aucune au-delà : « 2,4 Mo » aide à choisir
 * quand télécharger, « 38,2 Mo » n'ajoute rien à « 38 Mo ».
 */
export function formatFileSize(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1_000) return `${bytes} o`;

  const units = ["Ko", "Mo", "Go"] as const;
  let value = bytes / 1_000;
  let unit = 0;

  while (value >= 1_000 && unit < units.length - 1) {
    value /= 1_000;
    unit += 1;
  }

  const decimals = value < 10 ? 1 : 0;
  return `${new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)} ${units[unit]}`;
}

/**
 * Libellés des formats d'achat. Les codes viennent de la base (`format_type`) et
 * restent en anglais ; l'utilisateur, lui, ne voit que du français.
 *
 * « Numérique » et « Broché » sont le vocabulaire du document validé, employé
 * sans exception de la vignette du catalogue au bloc d'achat. Ils remplacent
 * « Livre numérique » / « Livre imprimé » : plus courts, ils tiennent sur une
 * ligne sous une couverture, là où les précédents se coupaient en deux.
 */
export const FORMAT_LABELS: Record<string, string> = {
  pdf: "Numérique",
  paper: "Broché",
};

export function formatTypeLabel(formatType: string): string {
  return FORMAT_LABELS[formatType] ?? formatType;
}

/**
 * Langues du contenu éditorial (`ContentLocale` côté API).
 *
 * Deux entrées seulement, parce que le modèle n'en connaît que deux : y mettre
 * la terre entière laisserait croire qu'une œuvre peut être publiée en lingala
 * aujourd'hui, ce qui est faux.
 */
export const LANGUAGE_LABELS: Record<string, string> = {
  fr: "Français",
  en: "Anglais",
};

export function languageLabel(language: string): string {
  return LANGUAGE_LABELS[language] ?? language;
}

/** Libellés des modes de livraison. */
export const DELIVERY_LABELS: Record<string, string> = {
  digital_download: "Téléchargement immédiat",
  physical_delivery: "Livraison à domicile",
  pickup: "Retrait sur place",
};

export function deliveryTypeLabel(deliveryType: string): string {
  return DELIVERY_LABELS[deliveryType] ?? deliveryType;
}

import type { LucideIcon } from "lucide-react";
import {
  BookType,
  CircleDollarSign,
  FileCheck2,
  FileText,
  Image,
  Layers,
  Tags,
  UserRound,
  AlignLeft,
} from "lucide-react";

/** Les neuf étapes de l'assistant, dans l'ordre du document. */
export type WizardStepKey =
  | "infos"
  | "description"
  | "auteur"
  | "categorie"
  | "couverture"
  | "formats"
  | "fichiers"
  | "prix"
  | "verification";

export interface WizardStep {
  key: WizardStepKey;
  label: string;
  icon: LucideIcon;
}

export const WIZARD_STEPS: readonly WizardStep[] = [
  { key: "infos", label: "Informations générales", icon: BookType },
  { key: "description", label: "Description", icon: AlignLeft },
  { key: "auteur", label: "Auteur", icon: UserRound },
  { key: "categorie", label: "Catégorie", icon: Tags },
  { key: "couverture", label: "Couverture", icon: Image },
  { key: "formats", label: "Formats", icon: Layers },
  { key: "fichiers", label: "Fichiers", icon: FileText },
  { key: "prix", label: "Prix", icon: CircleDollarSign },
  { key: "verification", label: "Vérification", icon: FileCheck2 },
];

/**
 * L'état de l'œuvre en cours de création, tel que l'assistant le connaît.
 *
 * Volontairement plat et sans méthode : ce qui décide de la soumission doit
 * se lire d'un coup d'œil et se tester sans monter de composant.
 */
export interface WizardDraftState {
  title: string;
  authorId: string;
  categoryId: string;
  shortDescription: string;
  description: string;
  coverPath: string | null;
  formats: readonly {
    id: string;
    formatType: string;
    /** Chaîne décimale telle que l'API la renvoie. */
    price: string;
    isDigital: boolean;
    hasFile: boolean;
  }[];
}

export interface WizardIssue {
  step: WizardStepKey;
  message: string;
  /**
   * `true` empêche la soumission à relecture.
   *
   * Ne bloquent que les manques qui rendent l'œuvre invendable ou que l'API
   * refuserait : un titre, un auteur, au moins un format, un prix par format,
   * un fichier par format numérique. Le reste — couverture, domaine,
   * présentation — est signalé sans jamais barrer la route : ce sont des
   * conseils éditoriaux, et en faire des obligations inventerait une règle
   * métier que le backend n'applique pas.
   */
  blocking: boolean;
}

/** Longueur de présentation en dessous de laquelle le document conseille d'étoffer. */
export const DESCRIPTION_MIN_ADVISED = 300;
export const DESCRIPTION_MAX_ADVISED = 900;

export function wizardIssues(draft: WizardDraftState): WizardIssue[] {
  const issues: WizardIssue[] = [];

  if (draft.title.trim() === "") {
    issues.push({ step: "infos", message: "Le titre est obligatoire.", blocking: true });
  }

  if (draft.authorId === "") {
    issues.push({
      step: "auteur",
      message: "Choisissez l’auteur de l’œuvre.",
      blocking: true,
    });
  }

  if (draft.shortDescription.trim() === "") {
    issues.push({
      step: "description",
      message: "L’accroche est ce que lisent vos futurs lecteurs dans le catalogue.",
      blocking: false,
    });
  }

  const descriptionLength = draft.description.trim().length;
  if (descriptionLength > 0 && descriptionLength < DESCRIPTION_MIN_ADVISED) {
    issues.push({
      step: "description",
      message: `Présentation courte (${descriptionLength} caractères). Visez entre ${DESCRIPTION_MIN_ADVISED} et ${DESCRIPTION_MAX_ADVISED}.`,
      blocking: false,
    });
  }

  if (draft.categoryId === "") {
    issues.push({
      step: "categorie",
      message: "Sans domaine, l’œuvre est plus difficile à trouver dans le catalogue.",
      blocking: false,
    });
  }

  if (draft.coverPath === null) {
    issues.push({
      step: "couverture",
      message: "Une fiche sans couverture se remarque mal dans le catalogue.",
      blocking: false,
    });
  }

  if (draft.formats.length === 0) {
    issues.push({
      step: "formats",
      message: "Ajoutez au moins un format : sans lui, l’œuvre ne peut pas être vendue.",
      blocking: true,
    });
  }

  for (const format of draft.formats) {
    if (format.isDigital && !format.hasFile) {
      issues.push({
        step: "fichiers",
        message: `Le format ${format.formatType} n’a pas de fichier : il ne pourrait pas être livré.`,
        blocking: true,
      });
    }

    if (!(Number(format.price) > 0)) {
      issues.push({
        step: "prix",
        message: `Indiquez un prix pour le format ${format.formatType}.`,
        blocking: true,
      });
    }
  }

  return issues;
}

/** Les étapes qui réclament une correction — sert à marquer la navigation latérale. */
export function blockingSteps(issues: readonly WizardIssue[]): Set<WizardStepKey> {
  return new Set(issues.filter((issue) => issue.blocking).map((issue) => issue.step));
}

export function canSubmitForReview(
  issues: readonly WizardIssue[],
  rightsAccepted: boolean,
): boolean {
  return rightsAccepted && issues.every((issue) => !issue.blocking);
}

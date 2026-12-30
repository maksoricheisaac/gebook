import { activityActionLabel } from "@gebook/shared/domain/activity-log";

import type { CommissionRule } from "./commission-rule.schema";

/**
 * Une entrée du journal d'activité portant sur une règle de commission.
 *
 * Même forme que `ActivityLogEntryResponse` côté API, réduite aux champs que
 * le panneau lit réellement.
 */
export interface CommissionRuleLogEntry {
  id: string;
  action: string;
  entityId: string | null;
  userName: string | null;
  userEmail: string | null;
  createdAt: string;
}

export interface CommissionRuleHistoryLine {
  id: string;
  /** « Règle « Livres brochés » créée », ou l'action seule si la règle n'existe plus. */
  text: string;
  /** Nom de l'auteur de l'action, jamais inventé : `null` si le journal ne le porte pas. */
  actor: string | null;
  createdAt: string;
}

/**
 * Met en phrase les entrées du journal pour le panneau « Historique ».
 *
 * Le document validé écrit « Règle « Livres brochés » créée à 15 % par Paul
 * Etoka ». Le taux n'y figure pas : `activity_logs` ne conserve ni
 * `oldValues` ni `newValues` pour ces trois actions, et reconstituer le taux
 * depuis la règle actuelle afficherait la valeur d'aujourd'hui sous une date
 * d'hier. La phrase s'arrête donc à ce qui est réellement tracé.
 *
 * Une règle supprimée n'est plus dans la liste : son nom est perdu, et
 * l'entrée le dit plutôt que de le deviner.
 */
export function commissionRuleHistory(
  entries: readonly CommissionRuleLogEntry[],
  rules: readonly CommissionRule[],
): CommissionRuleHistoryLine[] {
  const nameById = new Map(rules.map((rule) => [rule.id, rule.name]));

  return entries.map((entry) => {
    const name = entry.entityId === null ? undefined : nameById.get(entry.entityId);
    const label = activityActionLabel(entry.action);

    return {
      id: entry.id,
      text: name === undefined ? label : `${label} : « ${name} »`,
      actor: entry.userName ?? entry.userEmail,
      createdAt: entry.createdAt,
    };
  });
}

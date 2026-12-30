import type { TenantType } from "@gebook/shared/domain/tenant-shared";

import {
  commissionRuleScopeOf,
  type CommissionRule,
  type CommissionRuleScope,
} from "./commission-rule.schema";

/**
 * Lecture de la portée d'une règle de commission, et de ce qui la précède.
 *
 * `selectRule()` côté API choisit la règle applicable par portée décroissante
 * — auteur, espace, type d'espace, globale — puis, à portée égale, la plus
 * récemment entrée en vigueur. Rien ne le montrait à l'écran : une règle
 * saisie pouvait n'être jamais appliquée sans que personne ne le voie.
 *
 * Ce module ne réimplémente pas l'arbitrage ; il en déduit seulement ce qui
 * est **démontrable** depuis la liste affichée. Une règle propre à un auteur
 * masque la règle de son espace, mais rien ici ne dit à quel espace cet
 * auteur appartient : ce cas n'est donc pas annoncé, plutôt que deviné.
 */

/** Du plus spécifique au plus général — l'ordre de `selectRule()`. */
const PRIORITY: Record<CommissionRuleScope, number> = {
  author: 0,
  tenant: 1,
  tenant_type: 2,
  global: 3,
};

/** Libellé court du niveau de portée, pour la colonne du tableau. */
export const SCOPE_LABELS: Record<CommissionRuleScope, string> = {
  author: "Auteur",
  tenant: "Espace",
  tenant_type: "Type d’espace",
  global: "Globale",
};

/** Une règle ne pèse que si elle est active et dans sa fenêtre de validité. */
export function isInEffect(rule: CommissionRule, now: Date): boolean {
  if (rule.status !== "active") return false;
  if (new Date(rule.effectiveFrom) > now) return false;
  return rule.effectiveTo === null || new Date(rule.effectiveTo) > now;
}

export interface RuleInsight {
  scope: CommissionRuleScope;
  /**
   * Règle de **même portée et même cible** qui l'emporte, étant entrée en
   * vigueur plus tard. Celle-ci ne s'appliquera donc jamais.
   */
  maskedBy: CommissionRule | null;
  /**
   * Nombre de règles strictement plus spécifiques dont on peut prouver
   * qu'elles couvrent une partie de sa population. Informatif : la règle
   * s'applique toujours au reste.
   */
  moreSpecificCount: number;
}

/** Clé d'identité d'une portée : deux règles de même clé visent la même population. */
function targetKey(rule: CommissionRule): string {
  const scope = commissionRuleScopeOf(rule);
  if (scope === "author") return `author:${rule.authorId}`;
  if (scope === "tenant") return `tenant:${rule.tenantId}`;
  if (scope === "tenant_type") return `type:${rule.tenantType}`;
  return "global";
}

export function ruleInsights(
  rules: readonly CommissionRule[],
  /** Type de chaque espace, pour relier une règle d'espace à un type d'espace. */
  tenantTypeById: ReadonlyMap<string, TenantType>,
  now: Date,
): Map<string, RuleInsight> {
  const insights = new Map<string, RuleInsight>();
  const effective = rules.filter((rule) => isInEffect(rule, now));

  for (const rule of rules) {
    const scope = commissionRuleScopeOf(rule);
    const key = targetKey(rule);

    const maskedBy = !isInEffect(rule, now)
      ? null
      : (effective.find(
          (other) =>
            other.id !== rule.id &&
            targetKey(other) === key &&
            new Date(other.effectiveFrom) > new Date(rule.effectiveFrom),
        ) ?? null);

    const moreSpecificCount = effective.filter((other) => {
      if (other.id === rule.id) return false;
      const otherScope = commissionRuleScopeOf(other);
      if (PRIORITY[otherScope] >= PRIORITY[scope]) return false;

      // Une règle globale est précédée par toute règle plus spécifique.
      if (scope === "global") return true;

      /*
       * Pour un type d'espace, seule une règle d'espace du même type est
       * démontrablement en recouvrement. Une règle d'auteur le serait aussi,
       * mais la liste ne dit pas à quel espace l'auteur appartient.
       */
      if (scope === "tenant_type") {
        return (
          otherScope === "tenant" &&
          other.tenantId !== null &&
          tenantTypeById.get(other.tenantId) === rule.tenantType
        );
      }

      return false;
    }).length;

    insights.set(rule.id, { scope, maskedBy, moreSpecificCount });
  }

  return insights;
}

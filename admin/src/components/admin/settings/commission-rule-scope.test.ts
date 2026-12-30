import { describe, expect, it } from "vitest";

import type { TenantType } from "@gebook/shared/domain/tenant-shared";
import type { CommissionRule } from "./commission-rule.schema";
import { isInEffect, ruleInsights } from "./commission-rule-scope";

const NOW = new Date("2026-12-30T12:00:00.000Z");

function rule(overrides: Partial<CommissionRule> & { id: string }): CommissionRule {
  return {
    name: `Règle ${overrides.id}`,
    authorId: null,
    author: null,
    tenantId: null,
    tenant: null,
    tenantType: null,
    commissionType: "percentage",
    commissionValue: "20",
    calculationBase: "after_provider_fee",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
    effectiveTo: null,
    status: "active",
    ...overrides,
  };
}

const TYPES = new Map<string, TenantType>([
  ["t-fleuve", "publishing_house"],
  ["t-bernard", "independent_author"],
]);

describe("isInEffect", () => {
  it("écarte une règle inactive", () => {
    expect(isInEffect(rule({ id: "a", status: "inactive" }), NOW)).toBe(false);
  });

  it("écarte une règle pas encore entrée en vigueur", () => {
    expect(
      isInEffect(rule({ id: "a", effectiveFrom: "2027-01-01T00:00:00.000Z" }), NOW),
    ).toBe(false);
  });

  it("écarte une règle expirée", () => {
    expect(
      isInEffect(rule({ id: "a", effectiveTo: "2026-06-01T00:00:00.000Z" }), NOW),
    ).toBe(false);
  });

  it("garde une règle active, commencée et sans fin", () => {
    expect(isInEffect(rule({ id: "a" }), NOW)).toBe(true);
  });
});

describe("ruleInsights", () => {
  it("signale la règle masquée par une règle identique plus récente", () => {
    const ancienne = rule({ id: "old", effectiveFrom: "2026-01-01T00:00:00.000Z" });
    const recente = rule({ id: "new", effectiveFrom: "2026-06-01T00:00:00.000Z" });

    const insights = ruleInsights([ancienne, recente], TYPES, NOW);

    expect(insights.get("old")?.maskedBy?.id).toBe("new");
    // La plus récente, elle, s'applique.
    expect(insights.get("new")?.maskedBy).toBeNull();
  });

  it("ne confond pas deux portées différentes", () => {
    // Une règle d'espace ne masque pas la règle globale : elle la précède
    // pour cet espace seulement, ce qui est le fonctionnement voulu.
    const globale = rule({ id: "g" });
    const espace = rule({
      id: "e",
      tenantId: "t-fleuve",
      effectiveFrom: "2026-06-01T00:00:00.000Z",
    });

    const insights = ruleInsights([globale, espace], TYPES, NOW);

    expect(insights.get("g")?.maskedBy).toBeNull();
    expect(insights.get("g")?.moreSpecificCount).toBe(1);
  });

  it("ne tient pas une règle hors d'effet pour masquée", () => {
    // Elle ne s'applique pas, mais pas parce qu'une autre la couvre : dire
    // « masquée » enverrait l'administrateur chercher la mauvaise cause.
    const inactive = rule({ id: "i", status: "inactive" });
    const active = rule({ id: "a", effectiveFrom: "2026-06-01T00:00:00.000Z" });

    const insights = ruleInsights([inactive, active], TYPES, NOW);

    expect(insights.get("i")?.maskedBy).toBeNull();
  });

  it("ignore une règle future dans le calcul du masquage", () => {
    const actuelle = rule({ id: "now", effectiveFrom: "2026-01-01T00:00:00.000Z" });
    const future = rule({ id: "later", effectiveFrom: "2027-03-01T00:00:00.000Z" });

    const insights = ruleInsights([actuelle, future], TYPES, NOW);

    expect(insights.get("now")?.maskedBy).toBeNull();
  });

  it("relie une règle d'espace au type d'espace qu'elle précède", () => {
    const parType = rule({ id: "type", tenantType: "publishing_house" });
    const parEspace = rule({ id: "esp", tenantId: "t-fleuve" });
    const autreEspace = rule({ id: "esp2", tenantId: "t-bernard" });

    const insights = ruleInsights([parType, parEspace, autreEspace], TYPES, NOW);

    // Seul « t-fleuve » est une maison d'édition.
    expect(insights.get("type")?.moreSpecificCount).toBe(1);
  });

  it("compte toutes les règles plus spécifiques devant une règle globale", () => {
    const insights = ruleInsights(
      [
        rule({ id: "g" }),
        rule({ id: "a", authorId: "auth-1" }),
        rule({ id: "t", tenantId: "t-fleuve" }),
        rule({ id: "ty", tenantType: "publishing_house" }),
      ],
      TYPES,
      NOW,
    );

    expect(insights.get("g")?.moreSpecificCount).toBe(3);
  });

  it("n'annonce rien d'indémontrable sur une règle d'espace", () => {
    // Une règle d'auteur la précéderait, mais la liste ne dit pas de quel
    // espace relève cet auteur : deviner serait pire que se taire.
    const insights = ruleInsights(
      [rule({ id: "t", tenantId: "t-fleuve" }), rule({ id: "a", authorId: "auth-1" })],
      TYPES,
      NOW,
    );

    expect(insights.get("t")?.moreSpecificCount).toBe(0);
  });
});

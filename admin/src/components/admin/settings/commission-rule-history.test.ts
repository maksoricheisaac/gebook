import { describe, expect, it } from "vitest";

import {
  commissionRuleHistory,
  type CommissionRuleLogEntry,
} from "./commission-rule-history";
import type { CommissionRule } from "./commission-rule.schema";

function rule(overrides: Partial<CommissionRule> & { id: string }): CommissionRule {
  return {
    name: "Règle générale",
    authorId: null,
    tenantId: null,
    tenantType: null,
    commissionType: "percentage",
    commissionValue: "20",
    calculationBase: "gross",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
    effectiveTo: null,
    status: "active",
    ...overrides,
  } as CommissionRule;
}

function entry(overrides: Partial<CommissionRuleLogEntry>): CommissionRuleLogEntry {
  return {
    id: "log-1",
    action: "admin.commission-rule.create",
    entityId: "r1",
    userName: "Paul Etoka",
    userEmail: "p.etoka@exemple.com",
    createdAt: "2026-03-01T09:14:00.000Z",
    ...overrides,
  };
}

describe("commissionRuleHistory", () => {
  it("nomme la règle quand elle existe encore", () => {
    const [line] = commissionRuleHistory(
      [entry({ entityId: "r1" })],
      [rule({ id: "r1", name: "Livres brochés" })],
    );

    expect(line.text).toBe("Règle de commission créée : « Livres brochés »");
    expect(line.actor).toBe("Paul Etoka");
  });

  it("n’invente pas le nom d’une règle supprimée", () => {
    const [line] = commissionRuleHistory(
      [entry({ action: "admin.commission-rule.delete", entityId: "disparue" })],
      [rule({ id: "r1", name: "Livres brochés" })],
    );

    expect(line.text).toBe("Règle de commission supprimée");
    expect(line.text).not.toContain("«");
  });

  it("tombe sur l’adresse e-mail quand le nom manque", () => {
    const [line] = commissionRuleHistory([entry({ userName: null })], []);

    expect(line.actor).toBe("p.etoka@exemple.com");
  });

  it("laisse l’auteur de l’action à null quand le journal ne le porte pas", () => {
    const [line] = commissionRuleHistory(
      [entry({ userName: null, userEmail: null })],
      [],
    );

    expect(line.actor).toBeNull();
  });

  it("traduit les trois actions tracées par le service", () => {
    const lines = commissionRuleHistory(
      [
        entry({ id: "a", action: "admin.commission-rule.create", entityId: null }),
        entry({ id: "b", action: "admin.commission-rule.update", entityId: null }),
        entry({ id: "c", action: "admin.commission-rule.delete", entityId: null }),
      ],
      [],
    );

    expect(lines.map((line) => line.text)).toEqual([
      "Règle de commission créée",
      "Règle de commission modifiée",
      "Règle de commission supprimée",
    ]);
  });

  it("conserve l’ordre et l’horodatage renvoyés par l’API", () => {
    const lines = commissionRuleHistory(
      [
        entry({ id: "a", createdAt: "2026-06-30T17:40:00.000Z" }),
        entry({ id: "b", createdAt: "2026-03-01T10:14:00.000Z" }),
      ],
      [],
    );

    expect(lines.map((line) => line.createdAt)).toEqual([
      "2026-06-30T17:40:00.000Z",
      "2026-03-01T10:14:00.000Z",
    ]);
  });
});

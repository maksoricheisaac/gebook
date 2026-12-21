import { describe, expect, it } from "vitest";

import {
  buildCommissionRuleScopeFields,
  commissionRuleSchema,
  commissionRuleScopeDetail,
  commissionRuleScopeOf,
  type CommissionRule,
} from "./commission-rule.schema";

describe("commission-rule.schema", () => {
  it("refuse un pourcentage supérieur à 100 mais accepte un montant fixe élevé", () => {
    const tooHighPct = commissionRuleSchema.safeParse({
      name: "Test",
      scope: "global",
      commissionType: "percentage",
      commissionValue: "105",
      calculationBase: "after_provider_fee",
      effectiveFrom: "2026-01-01",
      status: "active",
    });
    expect(tooHighPct.success).toBe(false);

    const fixedAmount = commissionRuleSchema.safeParse({
      name: "Fixe",
      scope: "global",
      commissionType: "fixed",
      commissionValue: "500",
      calculationBase: "gross_amount",
      effectiveFrom: "2026-01-01",
      status: "active",
    });
    expect(fixedAmount.success).toBe(true);
  });

  it("impose tenantId ou tenantType selon la portée choisie", () => {
    const missingTenant = commissionRuleSchema.safeParse({
      name: "Tenant",
      scope: "tenant",
      commissionType: "percentage",
      commissionValue: "15",
      calculationBase: "after_provider_fee",
      effectiveFrom: "2026-01-01",
      status: "active",
    });
    expect(missingTenant.success).toBe(false);

    const validTenantType = commissionRuleSchema.safeParse({
      name: "Maisons",
      scope: "tenant_type",
      tenantType: "publishing_house",
      commissionType: "percentage",
      commissionValue: "15",
      calculationBase: "after_provider_fee",
      effectiveFrom: "2026-01-01",
      status: "active",
    });
    expect(validTenantType.success).toBe(true);
  });

  it("envoie null en mise à jour pour effacer une ancienne portée", () => {
    expect(
      buildCommissionRuleScopeFields(
        {
          name: "Générale",
          scope: "global",
          commissionType: "percentage",
          commissionValue: "10",
          calculationBase: "after_provider_fee",
          effectiveFrom: "2026-01-01",
          status: "active",
        },
        "update",
      ),
    ).toEqual({ tenantId: null, tenantType: null });
  });

  it("déduit portée et libellé depuis une règle existante", () => {
    const rule: CommissionRule = {
      id: "r1",
      name: "Collectifs",
      authorId: null,
      author: null,
      tenantId: null,
      tenant: null,
      tenantType: "collective",
      commissionType: "percentage",
      commissionValue: "12",
      calculationBase: "gross_amount",
      effectiveFrom: "2026-01-01T00:00:00.000Z",
      effectiveTo: null,
      status: "active",
    };

    expect(commissionRuleScopeOf(rule)).toBe("tenant_type");
    expect(commissionRuleScopeDetail(rule)).toBe("Collectif");
  });
});

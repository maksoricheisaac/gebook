import { z } from "zod";

import type { TenantType } from "@gebook/shared/domain/tenant-shared";

export interface CommissionRule {
  id: string;
  name: string;
  authorId: string | null;
  author: { penName: string } | null;
  tenantId: string | null;
  tenant: { name: string } | null;
  tenantType: TenantType | null;
  commissionType: "percentage" | "fixed";
  commissionValue: string;
  calculationBase: "gross_amount" | "after_provider_fee";
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "active" | "inactive";
}

export interface AdminTenantOption {
  id: string;
  name: string;
  slug: string;
  type: TenantType;
}

/**
 * Portées créables depuis cette interface. `author` existe en base (règles
 * historiques, créées ailleurs) mais ne peut pas être choisie ici — aucun
 * sélecteur d'auteur global n'existe côté Superadmin ; une règle propre à un
 * auteur reste affichée et modifiable sur ses autres champs, seule sa portée
 * n'est pas éditable depuis ce form.
 */
export const CREATABLE_SCOPES = ["global", "tenant", "tenant_type"] as const;
export type CommissionRuleScope = (typeof CREATABLE_SCOPES)[number] | "author";

export const TENANT_TYPE_LABELS: Record<TenantType, string> = {
  independent_author: "Auteur indépendant",
  publishing_house: "Maison d'édition",
  collective: "Collectif",
  cultural_organization: "Organisation culturelle",
};

export const BASE_LABELS: Record<string, string> = {
  gross_amount: "Montant brut",
  after_provider_fee: "Net après frais",
};

export const commissionRuleSchema = z
  .object({
    name: z.string().trim().min(1, "Le nom est obligatoire.").max(150),
    scope: z.enum(CREATABLE_SCOPES),
    tenantId: z.string().optional(),
    tenantType: z
      .enum([
        "independent_author",
        "publishing_house",
        "collective",
        "cultural_organization",
      ])
      .optional(),
    commissionType: z.enum(["percentage", "fixed"]),
    commissionValue: z
      .string()
      .trim()
      .regex(/^\d{1,8}(\.\d{1,4})?$/, "Nombre positif, quatre décimales maximum."),
    calculationBase: z.enum(["gross_amount", "after_provider_fee"]),
    effectiveFrom: z.string().min(1, "La date d’entrée en vigueur est obligatoire."),
    status: z.enum(["active", "inactive"]),
  })
  // Le plafond ne vaut que pour un pourcentage : une commission fixe peut valoir
  // n'importe quel montant. Même règle que la contrainte CHECK de la base.
  .refine(
    (values) =>
      values.commissionType !== "percentage" || Number(values.commissionValue) <= 100,
    {
      path: ["commissionValue"],
      message: "Un pourcentage ne peut pas dépasser 100 %.",
    },
  )
  .refine((values) => values.scope !== "tenant" || Boolean(values.tenantId), {
    path: ["tenantId"],
    message: "Choisissez un tenant.",
  })
  .refine((values) => values.scope !== "tenant_type" || Boolean(values.tenantType), {
    path: ["tenantType"],
    message: "Choisissez un type de tenant.",
  });

export type CommissionRuleFormValues = z.infer<typeof commissionRuleSchema>;

export const EMPTY_COMMISSION_RULE: CommissionRuleFormValues = {
  name: "",
  scope: "global",
  commissionType: "percentage",
  commissionValue: "10",
  calculationBase: "after_provider_fee",
  effectiveFrom: new Date().toISOString().slice(0, 10),
  status: "active",
};

export function commissionRuleScopeOf(rule: CommissionRule): CommissionRuleScope {
  if (rule.authorId) return "author";
  if (rule.tenantId) return "tenant";
  if (rule.tenantType) return "tenant_type";
  return "global";
}

export function commissionRuleScopeDetail(rule: CommissionRule): string {
  switch (commissionRuleScopeOf(rule)) {
    case "author":
      return rule.author ? `Propre à ${rule.author.penName}` : "Propre à un auteur";
    case "tenant":
      return rule.tenant ? `Propre à ${rule.tenant.name}` : "Propre à un tenant";
    case "tenant_type":
      return rule.tenantType ? TENANT_TYPE_LABELS[rule.tenantType] : "Type de tenant";
    default:
      return "Règle générale";
  }
}

/**
 * Traduit la portée choisie dans le formulaire vers les champs attendus par
 * l'API (`tenantId`/`tenantType` mutuellement exclusifs).
 */
export function buildCommissionRuleScopeFields(
  values: CommissionRuleFormValues,
  mode: "create" | "update",
): {
  tenantId?: string | null;
  tenantType?: CommissionRuleFormValues["tenantType"] | null;
} {
  const clear = mode === "update" ? null : undefined;
  return {
    tenantId: values.scope === "tenant" ? values.tenantId : clear,
    tenantType: values.scope === "tenant_type" ? values.tenantType : clear,
  };
}

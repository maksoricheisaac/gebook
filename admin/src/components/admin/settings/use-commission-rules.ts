"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { AdminApiError, adminFetch } from "@/src/lib/api/admin-api";
import type { Paginated } from "@gebook/shared/domain/api-types";
import {
  type AdminTenantOption,
  buildCommissionRuleScopeFields,
  type CommissionRule,
  type CommissionRuleFormValues,
} from "./commission-rule.schema";

function errorMessage(error: unknown): string {
  return error instanceof AdminApiError
    ? error.message
    : "Une erreur est survenue. Veuillez réessayer.";
}

interface UseCommissionRulesOptions {
  editing: CommissionRule | null;
  onSaved: () => void;
  onDeleteReset: (clearServerError: boolean) => void;
  onServerError: (message: string) => void;
}

export function useCommissionRules({
  editing,
  onSaved,
  onDeleteReset,
  onServerError,
}: UseCommissionRulesOptions) {
  const queryClient = useQueryClient();

  const rulesQuery = useQuery({
    queryKey: ["admin", "commission-rules"],
    queryFn: () => adminFetch<Paginated<CommissionRule>>("/commission-rules?perPage=100"),
  });

  // Répertoire des tenants pour le sélecteur de portée « Tenant » — au plus
  // 100 lignes (`AdminTenantsController`), pas de recherche serveur nécessaire.
  const tenantsQuery = useQuery({
    queryKey: ["admin", "tenants"],
    queryFn: () => adminFetch<AdminTenantOption[]>("/tenants"),
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "commission-rules"] });

  const createMutation = useMutation({
    mutationFn: (values: CommissionRuleFormValues) =>
      adminFetch<CommissionRule>("/commission-rules", {
        method: "POST",
        body: {
          name: values.name,
          ...buildCommissionRuleScopeFields(values, "create"),
          commissionType: values.commissionType,
          commissionValue: values.commissionValue,
          calculationBase: values.calculationBase,
          effectiveFrom: new Date(values.effectiveFrom).toISOString(),
          status: values.status,
        },
      }),
    onSuccess: async (rule) => {
      onSaved();
      toast.success(`Règle « ${rule.name} » créée.`);
      await invalidate();
    },
    onError: (error: unknown) => onServerError(errorMessage(error)),
  });

  const updateMutation = useMutation({
    mutationFn: (values: CommissionRuleFormValues & { id: string }) =>
      adminFetch<CommissionRule>(`/commission-rules/${values.id}`, {
        method: "PATCH",
        body: {
          name: values.name,
          ...(editing?.authorId ? {} : buildCommissionRuleScopeFields(values, "update")),
          commissionType: values.commissionType,
          commissionValue: values.commissionValue,
          calculationBase: values.calculationBase,
          effectiveFrom: new Date(values.effectiveFrom).toISOString(),
          status: values.status,
        },
      }),
    onSuccess: async (rule) => {
      onSaved();
      toast.success(`Règle « ${rule.name} » modifiée.`);
      await invalidate();
    },
    onError: (error: unknown) => onServerError(errorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id }: { id: string; name: string }) =>
      adminFetch<void>(`/commission-rules/${id}`, { method: "DELETE" }),
    onSuccess: async (_data, { name }) => {
      onDeleteReset(true);
      toast.success(name ? `Règle « ${name} » supprimée.` : "Règle supprimée.");
      await invalidate();
    },
    onError: (error: unknown) => {
      onDeleteReset(false);
      toast.error(errorMessage(error));
    },
  });

  return {
    rulesQuery,
    tenants: tenantsQuery.data ?? ([] as AdminTenantOption[]),
    createMutation,
    updateMutation,
    deleteMutation,
  };
}

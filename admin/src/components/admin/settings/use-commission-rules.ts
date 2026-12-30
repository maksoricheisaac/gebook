"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { AdminApiError, adminFetch } from "@/src/lib/api/admin-api";
import type { Paginated } from "@gebook/shared/domain/api-types";
import type { CommissionRuleLogEntry } from "./commission-rule-history";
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

  /*
   * Cet écran demande délibérément TOUTES les règles sur une seule page, au
   * plafond du serveur, et non une page à la fois.
   *
   * Ce n'est pas un oubli de pagination : la colonne « Portée » répond à la
   * question « cette règle s'appliquera-t-elle un jour ? », et une règle n'est
   * masquée que par rapport à l'ENSEMBLE des autres. Sur une page de vingt, le
   * calcul dirait n'importe quoi — et la recherche de l'écran, qui filtre côté
   * client, ne trouverait que ce que la page contient.
   *
   * Au-delà de cent règles, l'écran affiche un avertissement plutôt que de
   * laisser croire que son analyse est complète (voir `CommissionRuleManager`).
   */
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

  /*
   * Historique des règles — le panneau « Historique » du document validé.
   *
   * Rien à construire côté API : `AdminCommissionRulesService` écrit déjà
   * trois actions au journal d'activité (`create`, `update`, `delete`) avec
   * `entityType: 'commission_rule'`, et `GET /admin/logs` filtre sur ce champ.
   * Dix entrées suffisent au panneau ; le journal complet reste sur `/logs`.
   */
  const historyQuery = useQuery({
    queryKey: ["admin", "logs", "commission_rule"],
    queryFn: () =>
      adminFetch<Paginated<CommissionRuleLogEntry>>(
        "/logs?entityType=commission_rule&perPage=10",
      ),
  });

  const invalidate = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "commission-rules"] });
    await queryClient.invalidateQueries({
      queryKey: ["admin", "logs", "commission_rule"],
    });
  };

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
    historyQuery,
    tenants: tenantsQuery.data ?? ([] as AdminTenantOption[]),
    createMutation,
    updateMutation,
    deleteMutation,
  };
}

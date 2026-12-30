"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminFetch } from "@/src/lib/api/admin-api";
import type { Paginated } from "@gebook/shared/domain/api-types";
import {
  type AdminPaymentProvider,
  type ConnectionTestResponse,
  paymentProviderErrorMessage,
} from "./payment-providers.types";

interface UsePaymentProvidersOptions {
  configuringCode?: string;
  onTested: (result: ConnectionTestResponse) => void;
  onConfigured: () => void;
  onConfigureError: (message: string) => void;
  onDeleted: () => void;
}

export function usePaymentProviders({
  configuringCode,
  onTested,
  onConfigured,
  onConfigureError,
  onDeleted,
}: UsePaymentProvidersOptions) {
  const queryClient = useQueryClient();

  /*
   * `perPage` au plafond du serveur : un prestataire de paiement se compte sur
   * les doigts d'une main, et les quatre cartes de synthèse de cet écran
   * (actifs, configurés, en production) se calculent sur la liste reçue. Les
   * demander tous en une page garde ces chiffres justes ; si la plateforme en
   * comptait un jour davantage, `meta` le dirait et l'écran l'afficherait
   * plutôt que de laisser croire à un total.
   */
  const providersQuery = useQuery({
    queryKey: ["admin", "payment-providers"],
    queryFn: () =>
      adminFetch<Paginated<AdminPaymentProvider>>("/payment-providers?perPage=100"),
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "payment-providers"] });

  const statusMutation = useMutation({
    mutationFn: ({ code, status }: { code: string; status: "active" | "inactive" }) =>
      adminFetch<AdminPaymentProvider>(`/payment-providers/${code}/status`, {
        method: "PATCH",
        body: { status },
      }),
    onSuccess: async (provider) => {
      toast.success(
        `${provider.name} : ${provider.status === "active" ? "activé" : "désactivé"}.`,
      );
      await invalidate();
    },
    onError: (error: unknown) => toast.error(paymentProviderErrorMessage(error)),
  });

  const testMutation = useMutation({
    mutationFn: (code: string) =>
      adminFetch<ConnectionTestResponse>(`/payment-providers/${code}/test-connection`, {
        method: "POST",
      }),
    onSuccess: (result) => {
      onTested(result);
      const overallOk = result.payin?.ok && (result.payout === null || result.payout.ok);
      if (overallOk) {
        toast.success(`${result.code} : connexion réussie.`);
      } else {
        toast.error(`${result.code} : échec de connexion — voir le détail.`);
      }
    },
    onError: (error: unknown) => toast.error(paymentProviderErrorMessage(error)),
  });

  const configurationMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch<AdminPaymentProvider>(
        `/payment-providers/${configuringCode}/configuration`,
        { method: "PUT", body: payload },
      ),
    onSuccess: async (provider) => {
      toast.success(`${provider.name} : configuration enregistrée.`);
      onConfigured();
      await invalidate();
    },
    onError: (error: unknown) => onConfigureError(paymentProviderErrorMessage(error)),
  });

  const defaultMutation = useMutation({
    mutationFn: (code: string) =>
      adminFetch<AdminPaymentProvider>(`/payment-providers/${code}/default`, {
        method: "PUT",
      }),
    onSuccess: async (provider) => {
      toast.success(`${provider.name} est désormais le prestataire par défaut.`);
      await invalidate();
    },
    onError: (error: unknown) => toast.error(paymentProviderErrorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ code }: { code: string; name: string }) =>
      adminFetch<void>(`/payment-providers/${code}`, { method: "DELETE" }),
    onSuccess: async (_data, { name }) => {
      onDeleted();
      toast.success(name ? `${name} : supprimé.` : "Prestataire supprimé.");
      await invalidate();
    },
    onError: (error: unknown) => {
      onDeleted();
      toast.error(paymentProviderErrorMessage(error));
    },
  });

  return {
    providersQuery,
    statusMutation,
    testMutation,
    configurationMutation,
    defaultMutation,
    deleteMutation,
  };
}

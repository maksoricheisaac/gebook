"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import type { Payout, PayoutBalance, PayoutRequestForm } from "./payouts.types";

interface UseTenantPayoutsOptions {
  onRequested: () => void;
  onError: (message: string) => void;
}

export function useTenantPayouts({ onRequested, onError }: UseTenantPayoutsOptions) {
  const queryClient = useQueryClient();

  const balanceQuery = useQuery({
    queryKey: ["admin", "tenant", "payouts", "balance"],
    queryFn: () => adminFetch<PayoutBalance>("/tenant/payouts/balance"),
  });

  const payoutsQuery = useQuery({
    queryKey: ["admin", "tenant", "payouts"],
    queryFn: () => adminFetch<Payout[]>("/tenant/payouts"),
  });

  const requestMutation = useMutation({
    mutationFn: (form: PayoutRequestForm) =>
      adminFetch<Payout>("/tenant/payouts", { method: "POST", body: form }),
    onSuccess: async () => {
      onRequested();
      toast.success("Demande de retrait envoyée.");
      await queryClient.invalidateQueries({
        queryKey: ["admin", "tenant", "payouts"],
      });
      await queryClient.invalidateQueries({
        queryKey: ["admin", "tenant", "payouts", "balance"],
      });
    },
    onError: (e: unknown) => onError(adminErrorMessage(e, "Une erreur est survenue.")),
  });

  return {
    balanceQuery,
    payoutsQuery,
    requestMutation,
  };
}

export function usePlatformPayouts(onRejected: () => void) {
  const queryClient = useQueryClient();

  const payoutsQuery = useQuery({
    queryKey: ["admin", "payouts"],
    queryFn: () => adminFetch<Payout[]>("/payouts"),
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "payouts"] });

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<Payout>(`/payouts/${id}/approve`, { method: "PATCH" }),
    onSuccess: async () => {
      toast.success("Retrait approuvé.");
      await invalidate();
    },
    onError: (e: unknown) =>
      toast.error(adminErrorMessage(e, "Une erreur est survenue.")),
  });

  const markPaidMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<Payout>(`/payouts/${id}/mark-paid`, {
        method: "PATCH",
        body: {},
      }),
    onSuccess: async () => {
      toast.success("Retrait marqué comme payé.");
      await invalidate();
    },
    onError: (e: unknown) =>
      toast.error(adminErrorMessage(e, "Une erreur est survenue.")),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminFetch<Payout>(`/payouts/${id}/reject`, {
        method: "PATCH",
        body: { reason },
      }),
    onSuccess: async () => {
      onRejected();
      toast.success("Retrait refusé.");
      await invalidate();
    },
    onError: (e: unknown) =>
      toast.error(adminErrorMessage(e, "Une erreur est survenue.")),
  });

  return {
    payoutsQuery,
    approveMutation,
    markPaidMutation,
    rejectMutation,
  };
}

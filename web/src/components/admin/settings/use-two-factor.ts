"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { AccountApiError, accountFetch } from "@/src/lib/api/account-api";
import type {
  RecoveryCodesPayload,
  TwoFactorChallengeValues,
  TwoFactorEnrollment,
  TwoFactorStatus,
} from "./two-factor.schema";

const STATUS_KEY = ["account", "two-factor"] as const;

interface UseTwoFactorOptions {
  /** Reçoit le QR Code et la clé de saisie manuelle qui viennent d'être émis. */
  onEnrollmentStarted: (enrollment: TwoFactorEnrollment) => void;
  /** Reçoit les dix codes de récupération — l'unique occasion de les afficher. */
  onRecoveryCodes: (codes: string[]) => void;
  onDisabled: () => void;
  onError: (message: string) => void;
}

/**
 * Lectures et mutations de la section « Sécurité du compte ».
 *
 * L'état initial vient du composant serveur qui monte la page (`initialStatus`)
 * et sert de `initialData` à la requête : la carte s'affiche renseignée au
 * premier rendu, sans scintillement « chargement… » sur une information que le
 * serveur connaissait déjà.
 *
 * Après chaque changement, `router.refresh()` en plus de l'invalidation de la
 * requête : l'obligation faite aux administrateurs est évaluée côté serveur
 * (`requireAdminAccess()`), et la barre latérale comme la bannière d'alerte
 * continueraient d'afficher l'ancien état jusqu'à la prochaine navigation
 * complète.
 */
export function useTwoFactor(
  initialStatus: TwoFactorStatus,
  { onEnrollmentStarted, onRecoveryCodes, onDisabled, onError }: UseTwoFactorOptions,
) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const statusQuery = useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => accountFetch<TwoFactorStatus>("/me/2fa", { method: "GET" }),
    initialData: initialStatus,
  });

  const refresh = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    router.refresh();
  };

  const startEnrollment = useMutation({
    mutationFn: () => accountFetch<TwoFactorEnrollment>("/me/2fa", { method: "POST" }),
    onSuccess: onEnrollmentStarted,
    onError: (error: unknown) => onError(errorMessage(error)),
  });

  const confirmEnrollment = useMutation({
    mutationFn: (code: string) =>
      accountFetch<RecoveryCodesPayload>("/me/2fa/confirm", {
        method: "POST",
        body: { code },
      }),
    onSuccess: async ({ recoveryCodes }) => {
      onRecoveryCodes(recoveryCodes);
      toast.success("Double authentification activée.");
      await refresh();
    },
    onError: (error: unknown) => onError(errorMessage(error)),
  });

  const regenerateRecoveryCodes = useMutation({
    mutationFn: (values: TwoFactorChallengeValues) =>
      accountFetch<RecoveryCodesPayload>("/me/2fa/recovery-codes", {
        method: "POST",
        body: values,
      }),
    onSuccess: async ({ recoveryCodes }) => {
      onRecoveryCodes(recoveryCodes);
      toast.success("Nouveaux codes de récupération générés.");
      await refresh();
    },
    onError: (error: unknown) => onError(errorMessage(error)),
  });

  const disable = useMutation({
    mutationFn: (values: TwoFactorChallengeValues) =>
      accountFetch<void>("/me/2fa/disable", { method: "POST", body: values }),
    onSuccess: async () => {
      onDisabled();
      toast.success(
        "Double authentification désactivée. Vos autres sessions ont été déconnectées.",
      );
      await refresh();
    },
    onError: (error: unknown) => onError(errorMessage(error)),
  });

  return {
    status: statusQuery.data,
    startEnrollment,
    confirmEnrollment,
    regenerateRecoveryCodes,
    disable,
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof AccountApiError) {
    return error.message;
  }
  return "Une erreur est survenue. Veuillez réessayer.";
}

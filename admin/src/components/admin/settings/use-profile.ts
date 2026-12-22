"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { AccountApiError, accountFetch } from "@/src/lib/api/account-api";
import type { CurrentUser } from "@gebook/shared/domain/auth-shared";
import {
  buildProfilePayload,
  type PasswordFormValues,
  type ProfileFormValues,
} from "./profile.schema";

interface UseProfileOptions {
  /** Reçoit le profil enregistré, pour réaligner le formulaire sur lui. */
  onProfileSaved: (updated: CurrentUser) => void;
  onProfileError: (message: string) => void;
  onPasswordChanged: () => void;
  onPasswordError: (message: string) => void;
}

export function useProfile({
  onProfileSaved,
  onProfileError,
  onPasswordChanged,
  onPasswordError,
}: UseProfileOptions) {
  const router = useRouter();

  const profileMutation = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      accountFetch<CurrentUser>("/me", {
        method: "PATCH",
        body: buildProfilePayload(values),
      }),
    onSuccess: (updated) => {
      onProfileSaved(updated);
      toast.success("Profil mis à jour.");
      // La topbar et la barre latérale affichent le prénom depuis le layout
      // serveur (`requireAdminAccess()`) : sans ce rafraîchissement, elles
      // continueraient de montrer l'ancien nom jusqu'à la prochaine
      // navigation complète.
      router.refresh();
    },
    onError: (error: unknown) => onProfileError(profileErrorMessage(error)),
  });

  const passwordMutation = useMutation({
    mutationFn: (values: PasswordFormValues) =>
      accountFetch<void>("/me/password", { method: "POST", body: values }),
    onSuccess: () => {
      onPasswordChanged();
      toast.success("Mot de passe modifié. Vos autres sessions ont été déconnectées.");
    },
    onError: (error: unknown) => onPasswordError(profileErrorMessage(error)),
  });

  return { profileMutation, passwordMutation };
}

function profileErrorMessage(error: unknown): string {
  if (error instanceof AccountApiError) {
    return error.message;
  }
  return "Une erreur est survenue. Veuillez réessayer.";
}

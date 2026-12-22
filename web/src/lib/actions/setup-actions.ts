"use server";

import { redirect } from "next/navigation";
import { adminUrl } from "@/src/lib/shared/admin-url";
import { apiFetch } from "@/src/lib/server/api";
import { type AuthFormState, proxyAuthRequest } from "@/src/lib/actions/auth-actions";
import { parseFormData, toApiFieldErrors } from "@/src/lib/actions/form-validation";
import { createSuperadminSchema } from "@/src/lib/actions/setup.schema";

export interface SetupStatus {
  completed: boolean;
}

/** Lu côté serveur avant d'afficher l'assistant : la route ne sert plus à rien une fois fermée. */
export async function getSetupStatus(): Promise<SetupStatus> {
  return apiFetch<SetupStatus>("/setup/status", { revalidate: 0 });
}

export async function createSuperadminAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = parseFormData(createSuperadminSchema, formData);
  if (!parsed.ok) {
    return toApiFieldErrors(parsed.fieldErrors);
  }

  const result = await proxyAuthRequest("/setup/superadmin", parsed.data);

  if ("formState" in result) {
    return result.formState;
  }

  redirect(adminUrl());
}

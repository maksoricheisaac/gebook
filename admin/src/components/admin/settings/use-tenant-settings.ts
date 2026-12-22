"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import type { AdminTenantProfile as TenantProfile } from "@gebook/shared/domain/api-types";
import { emptyToUndefined } from "@gebook/shared/utils/translation-form";
import type { TenantSettingsFormValues } from "./tenant-settings.schema";

interface UseTenantSettingsOptions {
  onUpdated: () => void;
  onServerError: (message: string) => void;
}

export function useTenantSettings({
  onUpdated,
  onServerError,
}: UseTenantSettingsOptions) {
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ["admin", "tenant-settings"],
    queryFn: () => adminFetch<TenantProfile>("/tenant"),
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "tenant-settings"] });

  const updateMutation = useMutation({
    mutationFn: (values: TenantSettingsFormValues) =>
      adminFetch<TenantProfile>("/tenant", {
        method: "PATCH",
        body: {
          name: values.name,
          description: emptyToUndefined(values.description),
          website: emptyToUndefined(values.website),
          socialLinks: {
            facebook: emptyToUndefined(values.socialLinks.facebook),
            instagram: emptyToUndefined(values.socialLinks.instagram),
            x: emptyToUndefined(values.socialLinks.x),
            youtube: emptyToUndefined(values.socialLinks.youtube),
          },
        },
      }),
    onSuccess: async () => {
      onUpdated();
      toast.success("Paramètres enregistrés.");
      await invalidate();
    },
    onError: (error: unknown) => onServerError(adminErrorMessage(error)),
  });

  const logoMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.set("file", file);
      return adminFetch<TenantProfile>("/tenant/logo", {
        method: "POST",
        formData,
      });
    },
    onSuccess: async () => {
      toast.success("Logo mis à jour.");
      await invalidate();
    },
    onError: (error: unknown) => toast.error(adminErrorMessage(error)),
  });

  const coverMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.set("file", file);
      return adminFetch<TenantProfile>("/tenant/cover", {
        method: "POST",
        formData,
      });
    },
    onSuccess: async () => {
      toast.success("Image de couverture mise à jour.");
      await invalidate();
    },
    onError: (error: unknown) => toast.error(adminErrorMessage(error)),
  });

  return {
    profileQuery,
    updateMutation,
    logoMutation,
    coverMutation,
  };
}

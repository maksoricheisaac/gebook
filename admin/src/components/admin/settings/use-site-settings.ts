"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import {
  buildSiteSettingsPayload,
  type SiteSettings,
  type SiteSettingsFormValues,
} from "./site-settings.schema";

interface UseSiteSettingsOptions {
  onError: (message: string) => void;
}

/**
 * Lecture et enregistrement des coordonnées publiques du site.
 *
 * Le journal d'activité est invalidé en même temps : chaque modification y est
 * tracée, clé par clé, et l'écran « Journal » afficherait sinon une entrée de
 * retard.
 */
export function useSiteSettings({ onError }: UseSiteSettingsOptions) {
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ["admin", "site-settings"],
    queryFn: () => adminFetch<SiteSettings>("/site-settings"),
  });

  const saveMutation = useMutation({
    mutationFn: (values: SiteSettingsFormValues) =>
      adminFetch<SiteSettings>("/site-settings", {
        method: "PUT",
        body: buildSiteSettingsPayload(values),
      }),
    onSuccess: async () => {
      toast.success("Coordonnées enregistrées.");
      await queryClient.invalidateQueries({
        queryKey: ["admin", "site-settings"],
      });
      await queryClient.invalidateQueries({ queryKey: ["admin", "logs"] });
    },
    onError: (error: unknown) =>
      onError(adminErrorMessage(error, "Une erreur est survenue.")),
  });

  return {
    settings: settingsQuery.data,
    isLoading: settingsQuery.isLoading,
    saveMutation,
  };
}

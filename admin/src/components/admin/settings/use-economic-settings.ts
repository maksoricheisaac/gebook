"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import {
  buildEconomicSettingsPayload,
  type EconomicSettings,
  type EconomicSettingsFormValues,
} from "./economic-settings.schema";

interface UseEconomicSettingsOptions {
  onError: (message: string) => void;
}

/**
 * Lecture et enregistrement des réglages économiques.
 *
 * Après un enregistrement, le journal d'activité est invalidé en plus des
 * réglages : un changement de paramètre économique y est tracé, et l'écran
 * « Journal » le montrerait sinon avec une entrée de retard.
 *
 * Le réalignement du formulaire sur la réponse du serveur n'est pas déclaré
 * ici mais passé à `mutate()` par l'écran : le hook n'a pas à connaître
 * `reset`, et l'ordre d'appel reste libre — `useForm` a besoin des données
 * chargées, qui viennent de ce hook.
 */
export function useEconomicSettings({ onError }: UseEconomicSettingsOptions) {
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ["admin", "economic-settings"],
    queryFn: () => adminFetch<EconomicSettings>("/economic-settings"),
  });

  const saveMutation = useMutation({
    mutationFn: (values: EconomicSettingsFormValues) =>
      adminFetch<EconomicSettings>("/economic-settings", {
        method: "PUT",
        body: buildEconomicSettingsPayload(values),
      }),
    onSuccess: async () => {
      toast.success("Réglages enregistrés.");
      await queryClient.invalidateQueries({
        queryKey: ["admin", "economic-settings"],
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

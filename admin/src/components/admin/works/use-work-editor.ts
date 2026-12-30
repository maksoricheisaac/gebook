"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { AdminApiError, adminFetch } from "@/src/lib/api/admin-api";
import type { AdminWork as Work, Paginated } from "@gebook/shared/domain/api-types";
import { buildWorkTranslationsPayload, type WorkFormValues } from "./work-editor.schema";

export interface WorkSelectOption {
  id: string;
  name?: string;
  penName?: string;
}

interface UseWorkEditorOptions {
  workId: string;
  onUpdated: (updated: Work) => void;
  onCoverUpdated: () => void;
}

export function useWorkEditor({
  workId,
  onUpdated,
  onCoverUpdated,
}: UseWorkEditorOptions) {
  const queryClient = useQueryClient();

  const workQuery = useQuery({
    queryKey: ["admin", "works", workId],
    queryFn: () => adminFetch<Work>(`/works/${workId}`),
  });

  const authorsQuery = useQuery({
    queryKey: ["admin", "authors", "options"],
    queryFn: () => adminFetch<Paginated<WorkSelectOption>>("/authors?perPage=100"),
  });

  /*
   * Les catégories viennent du catalogue public, et non de
   * `GET /admin/categories` : cette route est réservée au rôle `admin` de la
   * plateforme, si bien que tout membre d'un espace — auteur comme éditeur —
   * recevait un 403 et un menu « Domaine » vide. Voir `app/api/categories`.
   */
  const categoriesQuery = useQuery({
    queryKey: ["catalog", "categories", "options"],
    queryFn: async (): Promise<WorkSelectOption[]> => {
      const response = await fetch("/api/categories");
      if (!response.ok) {
        throw new Error("Les catégories n’ont pas pu être chargées.");
      }
      return (await response.json()) as WorkSelectOption[];
    },
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "works", workId] });

  const updateMutation = useMutation({
    mutationFn: ({
      values,
      visibilityDirty,
    }: {
      values: WorkFormValues;
      visibilityDirty: boolean;
    }) =>
      adminFetch<Work>(`/works/${workId}`, {
        method: "PATCH",
        body: {
          authorId: values.authorId,
          categoryId: values.categoryId || undefined,
          slug: values.slug,
          status: values.status,
          // N'envoyer la visibilité que si l'auteur de la modification l'a
          // lui-même choisie dans le menu : sinon le champ reste à sa valeur
          // chargée (souvent `private`, la valeur par défaut d'une œuvre
          // jamais publiée) et l'enverrait tel quel, écrasant le filet de
          // sécurité du backend (`resolveVisibility`).
          visibility: visibilityDirty ? values.visibility : undefined,
          pageCount: values.pageCount,
          translations: buildWorkTranslationsPayload(values),
        },
      }),
    onSuccess: async (updated) => {
      onUpdated(updated);
      toast.success("Œuvre enregistrée.");
      await invalidate();
    },
  });

  const coverMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.set("file", file);
      return adminFetch<Work>(`/works/${workId}/cover`, {
        method: "POST",
        formData,
      });
    },
    onSuccess: async () => {
      onCoverUpdated();
      toast.success("Couverture mise à jour.");
      await invalidate();
    },
    onError: (error: unknown) => {
      toast.error(
        error instanceof AdminApiError ? error.message : "Le téléversement a échoué.",
      );
    },
  });

  return {
    work: workQuery.data,
    isLoading: workQuery.isLoading,
    authors: authorsQuery.data,
    categories: categoriesQuery.data,
    updateMutation,
    coverMutation,
  };
}

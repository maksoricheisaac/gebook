"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import type {
  AdminCategory as Category,
  Paginated,
} from "@gebook/shared/domain/api-types";
import {
  buildCategoryTranslationsPayload,
  type CategoryFormValues,
  type CategoryStats,
} from "./category.schema";

export const CATEGORY_PER_PAGE = 20;

interface UseCategoriesOptions {
  page: number;
  search: string;
  onSaved: () => void;
  onDeleteReset: (clearServerError: boolean) => void;
  onServerError: (message: string) => void;
}

export function useCategories({
  page,
  search,
  onSaved,
  onDeleteReset,
  onServerError,
}: UseCategoriesOptions) {
  const queryClient = useQueryClient();

  const listQuery = useQuery({
    queryKey: ["admin", "categories", page, search],
    queryFn: () =>
      adminFetch<Paginated<Category>>(
        `/categories?page=${page}&perPage=${CATEGORY_PER_PAGE}${search ? `&q=${encodeURIComponent(search)}` : ""}`,
      ),
  });

  const statsQuery = useQuery({
    queryKey: ["admin", "categories", "stats"],
    queryFn: () => adminFetch<CategoryStats>("/categories/stats"),
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });

  const createMutation = useMutation({
    mutationFn: (values: CategoryFormValues) =>
      adminFetch<Category>("/categories", {
        method: "POST",
        body: {
          slug: values.slug,
          translations: buildCategoryTranslationsPayload(values),
        },
      }),
    onSuccess: async (category) => {
      onSaved();
      toast.success(`Catégorie « ${category.name} » créée.`);
      await invalidate();
    },
    onError: (error: unknown) => onServerError(adminErrorMessage(error)),
  });

  const updateMutation = useMutation({
    mutationFn: (values: CategoryFormValues & { id: string }) =>
      adminFetch<Category>(`/categories/${values.id}`, {
        method: "PATCH",
        body: {
          slug: values.slug,
          translations: buildCategoryTranslationsPayload(values),
        },
      }),
    onSuccess: async (category) => {
      onSaved();
      toast.success(`Catégorie « ${category.name} » modifiée.`);
      await invalidate();
    },
    onError: (error: unknown) => onServerError(adminErrorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id }: { id: string; name: string }) =>
      adminFetch<void>(`/categories/${id}`, { method: "DELETE" }),
    onSuccess: async (_data, { name }) => {
      onDeleteReset(true);
      toast.success(name ? `Catégorie « ${name} » supprimée.` : "Catégorie supprimée.");
      await invalidate();
    },
    onError: (error: unknown) => {
      onDeleteReset(false);
      toast.error(adminErrorMessage(error));
    },
  });

  return {
    listQuery,
    stats: statsQuery.data,
    createMutation,
    updateMutation,
    deleteMutation,
  };
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import type { AuthorOption, Paginated } from "@gebook/shared/domain/api-types";
import type { WorkStatus } from "@gebook/shared/domain/work-status";
import type {
  WorkCategoryOption,
  WorkCreateFormValues,
  WorkListItem,
  WorkStats,
} from "./work-create.schema";

export const WORK_PER_PAGE = 20;

interface UseWorkListOptions {
  page: number;
  search: string;
  /** Onglet de statut, `null` pour « Toutes ». */
  status: WorkStatus | null;
  onCreated: (workId: string) => void;
  onDeleteReset: () => void;
  onServerError: (message: string) => void;
}

export function useWorkList({
  page,
  search,
  status,
  onCreated,
  onDeleteReset,
  onServerError,
}: UseWorkListOptions) {
  const queryClient = useQueryClient();

  const worksQuery = useQuery({
    queryKey: ["admin", "works", page, search, status],
    queryFn: () =>
      adminFetch<Paginated<WorkListItem>>(
        `/works?page=${page}&perPage=${WORK_PER_PAGE}${search ? `&q=${encodeURIComponent(search)}` : ""}${status ? `&status=${status}` : ""}`,
      ),
  });

  const statsQuery = useQuery({
    queryKey: ["admin", "works", "stats"],
    queryFn: () => adminFetch<WorkStats>("/works/stats"),
  });

  const authorsQuery = useQuery({
    queryKey: ["admin", "authors", "options"],
    queryFn: () => adminFetch<Paginated<AuthorOption>>("/authors?perPage=100"),
  });

  const categoriesQuery = useQuery({
    queryKey: ["admin", "categories", "options"],
    queryFn: () => adminFetch<Paginated<WorkCategoryOption>>("/categories?perPage=100"),
  });

  const createMutation = useMutation({
    mutationFn: (values: WorkCreateFormValues) =>
      adminFetch<{ id: string }>("/works", {
        method: "POST",
        body: {
          authorId: values.authorId,
          categoryId: values.categoryId || undefined,
          slug: values.slug,
          translations: { fr: { title: values.title } },
        },
      }),
    onSuccess: async (work) => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "works"] });
      toast.success("Œuvre créée.");
      onCreated(work.id);
    },
    onError: (error: unknown) =>
      onServerError(adminErrorMessage(error, "Une erreur est survenue.")),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id }: { id: string; title: string }) =>
      adminFetch<void>(`/works/${id}`, { method: "DELETE" }),
    onSuccess: async (_data, { title }) => {
      onDeleteReset();
      toast.success(title ? `Œuvre « ${title} » supprimée.` : "Œuvre supprimée.");
      await queryClient.invalidateQueries({ queryKey: ["admin", "works"] });
    },
    onError: (error: unknown) => {
      onDeleteReset();
      toast.error(adminErrorMessage(error, "Une erreur est survenue."));
    },
  });

  return {
    worksQuery,
    stats: statsQuery.data,
    authors: authorsQuery.data,
    categories: categoriesQuery.data,
    createMutation,
    deleteMutation,
  };
}

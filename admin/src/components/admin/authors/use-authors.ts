"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import type { AdminAuthor as Author, Paginated } from "@gebook/shared/domain/api-types";
import { emptyToUndefined } from "@gebook/shared/utils/translation-form";
import {
  type AuthorCreateFormValues,
  type AuthorDetailFormValues,
  type AuthorStats,
  type AuthorWorkSummary,
  buildAuthorTranslationsPayload,
} from "./author.schema";

export const AUTHOR_PER_PAGE = 20;

interface UseAuthorManagerOptions {
  page: number;
  search: string;
  onCreated: (authorId: string) => void;
  onDeleteReset: () => void;
  onServerError: (message: string) => void;
}

export function useAuthorManager({
  page,
  search,
  onCreated,
  onDeleteReset,
  onServerError,
}: UseAuthorManagerOptions) {
  const queryClient = useQueryClient();

  const listQuery = useQuery({
    queryKey: ["admin", "authors", page, search],
    queryFn: () =>
      adminFetch<Paginated<Author>>(
        `/authors?page=${page}&perPage=${AUTHOR_PER_PAGE}${search ? `&q=${encodeURIComponent(search)}` : ""}`,
      ),
  });

  const statsQuery = useQuery({
    queryKey: ["admin", "authors", "stats"],
    queryFn: () => adminFetch<AuthorStats>("/authors/stats"),
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "authors"] });

  const createMutation = useMutation({
    mutationFn: (values: AuthorCreateFormValues) =>
      adminFetch<Author>("/authors", {
        method: "POST",
        body: {
          penName: values.penName,
          slug: values.slug,
          country: values.country,
          city: values.city,
          status: values.status,
          translations: buildAuthorTranslationsPayload(values),
        },
      }),
    onSuccess: async (author) => {
      toast.success(`Auteur « ${author.penName} » créé.`);
      await invalidate();
      onCreated(author.id);
    },
    onError: (error: unknown) => onServerError(adminErrorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id }: { id: string; penName: string }) =>
      adminFetch<void>(`/authors/${id}`, { method: "DELETE" }),
    onSuccess: async (_data, { penName }) => {
      onDeleteReset();
      toast.success(penName ? `Auteur « ${penName} » supprimé.` : "Auteur supprimé.");
      await invalidate();
    },
    onError: (error: unknown) => {
      onDeleteReset();
      toast.error(adminErrorMessage(error));
    },
  });

  return {
    listQuery,
    stats: statsQuery.data,
    createMutation,
    deleteMutation,
  };
}

interface UseAuthorDetailOptions {
  authorId: string;
  onUpdated: (updated: Author) => void;
}

export function useAuthorDetail({ authorId, onUpdated }: UseAuthorDetailOptions) {
  const queryClient = useQueryClient();

  const authorQuery = useQuery({
    queryKey: ["admin", "authors", authorId],
    queryFn: () => adminFetch<Author>(`/authors/${authorId}`),
  });

  const worksQuery = useQuery({
    queryKey: ["admin", "works", "by-author", authorId],
    queryFn: () =>
      adminFetch<Paginated<AuthorWorkSummary>>(`/works?authorId=${authorId}&perPage=100`),
    enabled: Boolean(authorQuery.data),
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "authors", authorId] });

  const updateMutation = useMutation({
    mutationFn: (values: AuthorDetailFormValues) =>
      adminFetch<Author>(`/authors/${authorId}`, {
        method: "PATCH",
        body: {
          penName: values.penName,
          slug: values.slug,
          country: values.country,
          city: values.city,
          payoutMethod: values.payoutMethod,
          payoutPhone: values.payoutPhone,
          socialLinks: {
            facebook: emptyToUndefined(values.socialLinks.facebook),
            instagram: emptyToUndefined(values.socialLinks.instagram),
            x: emptyToUndefined(values.socialLinks.x),
            youtube: emptyToUndefined(values.socialLinks.youtube),
          },
          status: values.status,
          translations: buildAuthorTranslationsPayload(values),
        },
      }),
    onSuccess: async (updated) => {
      onUpdated(updated);
      toast.success("Auteur enregistré.");
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ["admin", "authors"] });
    },
  });

  const photoMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.set("file", file);
      return adminFetch<Author>(`/authors/${authorId}/photo`, {
        method: "POST",
        formData,
      });
    },
    onSuccess: async () => {
      toast.success("Photo mise à jour.");
      await invalidate();
    },
    onError: (error: unknown) => {
      toast.error(adminErrorMessage(error, "Le téléversement a échoué."));
    },
  });

  return {
    author: authorQuery.data,
    isLoading: authorQuery.isLoading,
    works: worksQuery.data,
    updateMutation,
    photoMutation,
  };
}

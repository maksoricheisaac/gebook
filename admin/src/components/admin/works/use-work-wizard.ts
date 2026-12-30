"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import { uploadWithProgress } from "@/src/lib/api/admin-upload";
import type {
  AdminWork,
  AdminWorkFormat,
  Paginated,
} from "@gebook/shared/domain/api-types";
import type { WorkSelectOption } from "./use-work-editor";

export interface WizardInfos {
  title: string;
  subtitle: string;
  pageCount: string;
  isbn: string;
  publicationYear: string;
}

export interface WizardTexts {
  shortDescription: string;
  description: string;
}

/**
 * Données et écritures de l'assistant de création.
 *
 * Le brouillon n'existe en base qu'à partir du moment où le titre ET l'auteur
 * sont connus : `CreateWorkDto` exige `authorId`, et le document place
 * l'auteur à la troisième étape. Avant cela, la saisie vit en mémoire et
 * l'assistant ne prétend pas enregistrer quoi que ce soit — annoncer un
 * « brouillon enregistré » qui n'existe pas serait le pire des mensonges sur
 * un écran dont c'est la promesse centrale.
 */
export function useWorkWizard(initialWorkId: string | null) {
  const queryClient = useQueryClient();
  const [workId, setWorkId] = useState<string | null>(initialWorkId);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});

  const markSaved = (): void => {
    setSavedAt(new Date());
    setError(null);
  };

  const fail = (cause: unknown): void => setError(adminErrorMessage(cause));

  const authorsQuery = useQuery({
    queryKey: ["admin", "authors", "options"],
    queryFn: () => adminFetch<Paginated<WorkSelectOption>>("/authors?perPage=100"),
  });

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

  /** L'œuvre telle que l'API la connaît — seulement une fois le brouillon créé. */
  const workQuery = useQuery({
    queryKey: ["admin", "works", workId],
    queryFn: () => adminFetch<AdminWork>(`/works/${workId}`),
    enabled: workId !== null,
  });

  /*
   * Les formats se lisent sur la fiche de l'œuvre : l'API n'expose pas de
   * `GET /works/:id/formats` — seulement la création, la modification, la
   * suppression et le dépôt de fichier. `useFormatManager` fait de même.
   */
  const formatsQuery = useQuery({
    queryKey: ["admin", "works", workId, "formats"],
    queryFn: async () => {
      const work = await adminFetch<{ formats: AdminWorkFormat[] }>(`/works/${workId}`);
      return work.formats;
    },
    enabled: workId !== null,
  });

  const refresh = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "works", workId] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "works", workId, "formats"] }),
    ]);
  };

  /** Crée le brouillon, ou met à jour celui qui existe déjà. */
  const save = useMutation({
    mutationFn: async (payload: {
      infos: WizardInfos;
      texts: WizardTexts;
      authorId: string;
      categoryId: string;
      slug: string;
    }): Promise<AdminWork | null> => {
      const { infos, texts, authorId, categoryId, slug } = payload;

      // Rien à enregistrer tant que l'API n'a pas de quoi créer la ligne.
      if (workId === null && (authorId === "" || infos.title.trim() === "")) {
        return null;
      }

      const translations = {
        fr: {
          title: infos.title.trim(),
          subtitle: infos.subtitle.trim() || undefined,
          shortDescription: texts.shortDescription.trim() || undefined,
          description: texts.description.trim() || undefined,
        },
      };

      const common = {
        authorId,
        categoryId: categoryId || undefined,
        isbn: infos.isbn.trim() || undefined,
        pageCount: infos.pageCount ? Number(infos.pageCount) : undefined,
        publicationYear: infos.publicationYear
          ? Number(infos.publicationYear)
          : undefined,
        translations,
      };

      if (workId === null) {
        return adminFetch<AdminWork>("/works", {
          method: "POST",
          body: { ...common, slug, status: "draft" },
        });
      }

      return adminFetch<AdminWork>(`/works/${workId}`, {
        method: "PATCH",
        body: { ...common, slug },
      });
    },
    onSuccess: async (created) => {
      if (created && workId === null) {
        setWorkId(created.id);
      }
      if (created) {
        markSaved();
        await refresh();
      }
    },
    onError: fail,
  });

  const uploadCover = useMutation({
    mutationFn: (file: File) => {
      if (workId === null) {
        throw new Error("Enregistrez d’abord les informations de l’œuvre.");
      }
      const formData = new FormData();
      formData.set("file", file);
      return adminFetch<AdminWork>(`/works/${workId}/cover`, {
        method: "POST",
        formData,
      });
    },
    onSuccess: async () => {
      markSaved();
      await refresh();
    },
    onError: fail,
  });

  const addFormat = useMutation({
    mutationFn: (input: { formatType: string; deliveryType: string }) =>
      adminFetch<AdminWorkFormat>(`/works/${workId}/formats`, {
        method: "POST",
        body: { ...input, price: "0", unlimitedStock: true, isAvailable: false },
      }),
    onSuccess: async () => {
      markSaved();
      await refresh();
    },
    onError: fail,
  });

  const removeFormat = useMutation({
    mutationFn: (formatId: string) =>
      adminFetch<void>(`/works/${workId}/formats/${formatId}`, { method: "DELETE" }),
    onSuccess: async () => {
      markSaved();
      await refresh();
    },
    onError: fail,
  });

  const setPrice = useMutation({
    mutationFn: (input: { formatId: string; price: string }) =>
      adminFetch<AdminWorkFormat>(`/works/${workId}/formats/${input.formatId}`, {
        method: "PATCH",
        body: { price: input.price },
      }),
    onSuccess: async () => {
      markSaved();
      await refresh();
    },
    onError: fail,
  });

  const uploadFile = useMutation({
    mutationFn: ({ formatId, file }: { formatId: string; file: File }) => {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("fileType", "full");
      setUploadProgress((p) => ({ ...p, [formatId]: 0 }));
      return uploadWithProgress(
        `/works/${workId}/formats/${formatId}/file`,
        formData,
        (fraction) => setUploadProgress((p) => ({ ...p, [formatId]: fraction })),
      );
    },
    onSuccess: async (_result, { formatId }) => {
      setUploadProgress((p) => {
        const next = { ...p };
        delete next[formatId];
        return next;
      });
      markSaved();
      await refresh();
    },
    onError: (cause: unknown, { formatId }) => {
      setUploadProgress((p) => {
        const next = { ...p };
        delete next[formatId];
        return next;
      });
      fail(cause);
    },
  });

  /**
   * Soumet l'œuvre à la relecture.
   *
   * `status: "submitted"` est la seule transition qu'un auteur puisse
   * demander (`assertAllowedStatus`, permission `author-self`). Les formats
   * passent disponibles au même moment : créés à `isAvailable: false` pour
   * qu'un brouillon inachevé n'apparaisse jamais à la vente, ils n'ont plus
   * de raison de le rester une fois l'œuvre complète et soumise.
   */
  const submitForReview = useMutation({
    mutationFn: async (formatIds: readonly string[]): Promise<void> => {
      for (const formatId of formatIds) {
        await adminFetch<AdminWorkFormat>(`/works/${workId}/formats/${formatId}`, {
          method: "PATCH",
          body: { isAvailable: true },
        });
      }
      await adminFetch<AdminWork>(`/works/${workId}`, {
        method: "PATCH",
        body: { status: "submitted" },
      });
    },
    onError: fail,
  });

  return {
    workId,
    /** Vrai tant que la fiche du brouillon repris n'est pas chargée. */
    isLoadingWork: workQuery.isLoading,
    loadError: workQuery.isError || formatsQuery.isError,
    work: workQuery.data,
    formats: formatsQuery.data ?? [],
    authors: authorsQuery.data?.data ?? [],
    categories: categoriesQuery.data,
    savedAt,
    error,
    setError,
    uploadProgress,
    save,
    uploadCover,
    addFormat,
    removeFormat,
    setPrice,
    uploadFile,
    submitForReview,
  };
}

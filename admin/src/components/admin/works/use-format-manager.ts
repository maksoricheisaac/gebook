"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import { uploadWithProgress } from "@/src/lib/api/admin-upload";
import type { AdminWorkFormat as WorkFormat } from "@gebook/shared/domain/api-types";
import { FORMAT_LABELS } from "@gebook/shared/utils/format";

/*
 * Les libellés viennent de `FORMAT_LABELS` : « Numérique » et « Broché » doivent
 * désigner la même chose dans le back-office et sur le site public, sinon un
 * éditeur crée un « PDF » et le lecteur achète un « Numérique ».
 */
export const FORMAT_TYPES = [
  {
    value: "pdf",
    label: FORMAT_LABELS.pdf,
    deliveryType: "digital_download",
  },
  {
    value: "paper",
    label: FORMAT_LABELS.paper,
    deliveryType: "physical_delivery",
  },
] as const;

export type WorkFormatChoice = (typeof FORMAT_TYPES)[number]["value"];

export interface NewWorkFormatDraft {
  formatType: WorkFormatChoice;
  price: string;
  stockQuantity: string;
  unlimitedStock: boolean;
}

export const EMPTY_FORMAT_DRAFT: NewWorkFormatDraft = {
  formatType: "pdf",
  price: "",
  stockQuantity: "",
  unlimitedStock: false,
};

export const ACCEPT_BY_FORMAT: Record<string, string> = {
  pdf: "application/pdf",
};

interface UseFormatManagerOptions {
  workId: string;
  onCreated: () => void;
  onDeleted: () => void;
  onError: (message: string | null) => void;
  onProgress: (formatId: string, fraction: number | null) => void;
}

export function useFormatManager({
  workId,
  onCreated,
  onDeleted,
  onError,
  onProgress,
}: UseFormatManagerOptions) {
  const queryClient = useQueryClient();

  const formatsQuery = useQuery({
    queryKey: ["admin", "works", workId, "formats"],
    queryFn: async () => {
      const work = await adminFetch<{ formats: WorkFormat[] }>(`/works/${workId}`);
      return work.formats;
    },
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "works", workId] });

  const createFormat = useMutation({
    mutationFn: (draft: NewWorkFormatDraft) => {
      const definition = FORMAT_TYPES.find((f) => f.value === draft.formatType)!;
      const isPhysical = definition.deliveryType === "physical_delivery";
      return adminFetch<WorkFormat>(`/works/${workId}/formats`, {
        method: "POST",
        body: {
          formatType: draft.formatType,
          price: draft.price,
          deliveryType: definition.deliveryType,
          ...(isPhysical && {
            unlimitedStock: draft.unlimitedStock,
            ...(!draft.unlimitedStock &&
              draft.stockQuantity !== "" && {
                stockQuantity: Number(draft.stockQuantity),
              }),
          }),
        },
      });
    },
    onSuccess: async () => {
      onCreated();
      onError(null);
      await invalidate();
    },
    onError: (e: unknown) => onError(adminErrorMessage(e)),
  });

  const updateStock = useMutation({
    mutationFn: ({
      formatId,
      stockQuantity,
      unlimitedStock,
    }: {
      formatId: string;
      stockQuantity?: number;
      unlimitedStock?: boolean;
    }) =>
      adminFetch<WorkFormat>(`/works/${workId}/formats/${formatId}`, {
        method: "PATCH",
        body: { stockQuantity, unlimitedStock },
      }),
    onSuccess: invalidate,
    onError: (e: unknown) => onError(adminErrorMessage(e)),
  });

  const deleteFormat = useMutation({
    mutationFn: (formatId: string) =>
      adminFetch<void>(`/works/${workId}/formats/${formatId}`, {
        method: "DELETE",
      }),
    onSuccess: async () => {
      onDeleted();
      await invalidate();
    },
    onError: (e: unknown) => {
      onDeleted();
      onError(adminErrorMessage(e));
    },
  });

  const toggleAvailable = useMutation({
    mutationFn: (format: WorkFormat) =>
      adminFetch<WorkFormat>(`/works/${workId}/formats/${format.id}`, {
        method: "PATCH",
        body: { isAvailable: !format.isAvailable },
      }),
    onSuccess: invalidate,
    onError: (e: unknown) => onError(adminErrorMessage(e)),
  });

  const uploadFile = useMutation({
    mutationFn: ({ formatId, file }: { formatId: string; file: File }) => {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("fileType", "full");
      onProgress(formatId, 0);
      return uploadWithProgress(
        `/works/${workId}/formats/${formatId}/file`,
        formData,
        (fraction) => onProgress(formatId, fraction),
      );
    },
    onSuccess: async (_result, { formatId }) => {
      onError(null);
      onProgress(formatId, null);
      await invalidate();
    },
    onError: (e: unknown, { formatId }) => {
      onError(adminErrorMessage(e));
      onProgress(formatId, null);
    },
  });

  return {
    formats: formatsQuery.data,
    isLoading: formatsQuery.isLoading,
    createFormat,
    updateStock,
    deleteFormat,
    toggleAvailable,
    uploadFile,
  };
}

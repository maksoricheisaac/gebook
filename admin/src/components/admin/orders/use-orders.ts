"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import type {
  AdminOrder,
  AdminOrderSummary,
  Paginated,
} from "@gebook/shared/domain/api-types";
import { orderStatusLabel } from "@gebook/shared/domain/order-status-labels";
import {
  ORDER_PER_PAGE,
  type OrderSortDirection,
  type OrderSortField,
  type OrderStats,
} from "./orders.types";

interface UseOrderListOptions {
  page: number;
  statusFilter: string;
  search: string;
  sortBy: OrderSortField;
  sortDir: OrderSortDirection;
  /** Reçoit la phrase à annoncer : l'écran décide où l'afficher, pas le hook. */
  onStatusChanged: (message: string) => void;
  onError: (message: string) => void;
  /** Appelé dans les deux cas, pour relâcher la ligne marquée « en cours ». */
  onSettled: () => void;
}

/**
 * Données de la liste des commandes.
 *
 * Recherche, filtre et tri sont transmis au serveur plutôt que de charger
 * cent lignes pour les retrier en mémoire : la pagination réelle en dépend
 * directement. Chacun entre dans la clé de requête, ce qui suffit à TanStack
 * Query pour refaire l'appel — aucun effet n'est nécessaire.
 */
export function useOrderList({
  page,
  statusFilter,
  search,
  sortBy,
  sortDir,
  onStatusChanged,
  onError,
  onSettled,
}: UseOrderListOptions) {
  const queryClient = useQueryClient();

  const listQuery = useQuery({
    queryKey: ["admin", "orders", page, statusFilter, search, sortBy, sortDir],
    queryFn: () =>
      adminFetch<Paginated<AdminOrderSummary>>(
        `/orders?page=${page}&perPage=${ORDER_PER_PAGE}&sortBy=${sortBy}&sortDir=${sortDir}` +
          (statusFilter ? `&status=${statusFilter}` : "") +
          (search ? `&q=${encodeURIComponent(search)}` : ""),
      ),
  });

  const statsQuery = useQuery({
    queryKey: ["admin", "orders", "stats"],
    queryFn: () => adminFetch<OrderStats>("/orders/stats"),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      adminFetch<AdminOrderSummary>(`/orders/${id}/status`, {
        method: "PATCH",
        body: { status },
      }),
    onSuccess: async (order) => {
      const message = `Commande ${order.orderNumber} : statut passé à « ${orderStatusLabel(order.status)} ».`;
      onStatusChanged(message);
      toast.success(message);
      await queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
    onError: (error: unknown) => {
      const message = adminErrorMessage(error, "Une erreur est survenue.");
      onError(message);
      toast.error(message);
    },
    onSettled,
  });

  return {
    listQuery,
    stats: statsQuery.data,
    statusMutation,
  };
}

interface UseOrderDetailOptions {
  orderId: string;
  onError: (message: string) => void;
  /** Succès d'une action : l'écran en profite pour effacer son erreur précédente. */
  onSucceeded: () => void;
  /** Le remboursement se décide dans une boîte de confirmation, qu'il faut refermer. */
  onRefundSettled: () => void;
}

/**
 * Données de la fiche d'une commande.
 *
 * Le remboursement est une mutation distincte du changement de statut, et non
 * une transition parmi d'autres : il rend les fonds chez le prestataire et
 * révoque l'accès du lecteur, ce que `PATCH /orders/:id/status` refuse
 * désormais systématiquement de faire.
 */
export function useOrderDetail({
  orderId,
  onError,
  onSucceeded,
  onRefundSettled,
}: UseOrderDetailOptions) {
  const queryClient = useQueryClient();

  const orderQuery = useQuery({
    queryKey: ["admin", "orders", orderId],
    queryFn: () => adminFetch<AdminOrder>(`/orders/${orderId}`),
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });

  const statusMutation = useMutation({
    mutationFn: (status: string) =>
      adminFetch<AdminOrder>(`/orders/${orderId}/status`, {
        method: "PATCH",
        body: { status },
      }),
    onSuccess: async (updated) => {
      onSucceeded();
      toast.success(`Statut passé à « ${orderStatusLabel(updated.status)} ».`);
      await invalidate();
    },
    onError: (error: unknown) =>
      onError(adminErrorMessage(error, "Une erreur est survenue.")),
  });

  const refundMutation = useMutation({
    mutationFn: () =>
      adminFetch<AdminOrder>(`/orders/${orderId}/refund`, { method: "POST" }),
    onSuccess: async () => {
      onSucceeded();
      onRefundSettled();
      toast.success("Commande remboursée, accès révoqué.");
      await invalidate();
    },
    onError: (error: unknown) => {
      onRefundSettled();
      onError(adminErrorMessage(error, "Une erreur est survenue."));
    },
  });

  return {
    order: orderQuery.data,
    isLoading: orderQuery.isLoading,
    statusMutation,
    refundMutation,
  };
}

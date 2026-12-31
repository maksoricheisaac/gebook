"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Clock3,
  PackageCheck,
  Pencil,
  ReceiptText,
  Search,
  XCircle,
} from "lucide-react";

import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import { DataTableActionMenu } from "@/src/components/admin/shell/data-table-action-menu";
import { IdCell } from "@gebook/shared/ui/id-cell";
import { DataRow, DataRowFull, DataTable } from "@gebook/shared/ui/data-table";
import { FormError } from "@gebook/shared/ui/field";
import { Input, Select } from "@gebook/shared/ui/input";
import { TableSkeleton } from "@gebook/shared/ui/states";
import { formatDateTime, formatPrice } from "@gebook/shared/utils/format";
import { OrderStatusBadge } from "@/src/components/orders/order-status-badge";
import { orderStatusLabel } from "@gebook/shared/domain/order-status-labels";
import { allowedTransitions } from "@gebook/shared/domain/order-transitions";
import { useOrderList } from "./use-orders";
import {
  ORDER_STATUS_OPTIONS,
  type OrderSortDirection,
  type OrderSortField,
} from "./orders.types";

/**
 * Liste des commandes du back-office.
 *
 * Le changement de statut reste une liste déroulante par ligne — c'est l'action
 * la plus fréquente et elle doit tenir en un geste. Recherche, filtre par
 * statut et tri des colonnes passent tous par le serveur (`AdminListOrdersQuery`)
 * plutôt que de charger 100 lignes pour les retrier en mémoire — la pagination
 * réelle (`AdminPagination`) en dépend directement.
 */
export function OrderList() {
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<OrderSortField>("createdAt");
  const [sortDir, setSortDir] = useState<OrderSortDirection>("desc");
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  // Un changement de recherche ou de filtre doit revenir à la page 1. Les deux
  // états sont posés depuis l'événement, pas depuis un effet : filtrer est une
  // action de l'utilisateur, pas une synchronisation avec un système externe.
  // Même motif que `work-list.tsx`.
  function handleSearchChange(value: string): void {
    setSearch(value);
    setPage(1);
  }

  function handleStatusFilterChange(value: string): void {
    setStatusFilter(value);
    setPage(1);
  }

  const toggleSort = (field: OrderSortField): void => {
    if (field === sortBy) {
      setSortDir((dir) => (dir === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
  };

  const { listQuery, stats, statusMutation } = useOrderList({
    page,
    statusFilter,
    search,
    sortBy,
    sortDir,
    onStatusChanged: (message) => {
      setServerError(null);
      setNotice(message);
    },
    onError: (message) => {
      setNotice(null);
      setServerError(message);
    },
    onSettled: () => setPendingId(null),
  });

  const { data, isLoading, isError, refetch } = listQuery;
  const orders = data?.data ?? [];

  const sortIcon = (field: OrderSortField): React.ReactNode => {
    if (sortBy !== field) {
      return <ArrowUpDown aria-hidden className="size-3.5 opacity-40" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp aria-hidden className="size-3.5" />
    ) : (
      <ArrowDown aria-hidden className="size-3.5" />
    );
  };

  const sortableHeader = (
    field: OrderSortField,
    label: string,
    className?: string,
  ): React.ReactNode => (
    <th scope="col" className={className}>
      <button
        type="button"
        onClick={() => toggleSort(field)}
        /*
         * `-my-3 py-3` : le bouton reprend la hauteur de la cellule au lieu
         * des 16 px de son seul texte. Sur un téléphone, un en-tête de tri de
         * 16 px de haut se rate une fois sur deux, et rien dans l'apparence ne
         * change.
         */
        className="hover:text-secondary -my-3 inline-flex cursor-pointer items-center gap-1 py-3"
      >
        {label}
        {sortIcon(field)}
      </button>
    </th>
  );

  return (
    <div className="space-y-6">
      <AdminStatGrid>
        <AdminStatCard
          label="Commandes"
          value={stats?.total ?? data?.meta.total ?? 0}
          icon={ReceiptText}
        />
        <AdminStatCard label="Payées" value={stats?.paid ?? 0} icon={PackageCheck} />
        <AdminStatCard label="En attente" value={stats?.pending ?? 0} icon={Clock3} />
        <AdminStatCard label="Annulées" value={stats?.cancelled ?? 0} icon={XCircle} />
      </AdminStatGrid>

      <FormError message={serverError ?? undefined} />

      {/* Confirmation annoncée sans voler le focus : l'administrateur enchaîne
          souvent plusieurs changements de statut à la suite. */}
      <p aria-live="polite" className="text-primary text-sm">
        {notice}
      </p>

      <AdminTablePanel
        title="Commandes"
        description={
          data
            ? `${data.meta.total} au total. Le changement de statut est appliqué immédiatement.`
            : undefined
        }
        actions={
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:flex-none">
              <Search
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              />
              <Input
                type="search"
                placeholder="N° de commande, client…"
                value={search}
                onChange={(event) => handleSearchChange(event.target.value)}
                className="h-9 w-full pl-8 sm:w-56"
                aria-label="Rechercher une commande"
              />
            </div>
            <Select
              aria-label="Filtrer par statut"
              value={statusFilter}
              onChange={(event) => handleStatusFilterChange(event.target.value)}
              className="h-9 w-full sm:w-48"
            >
              <option value="">Tous les statuts</option>
              {ORDER_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {orderStatusLabel(status)}
                </option>
              ))}
            </Select>
          </div>
        }
      >
        {isLoading ? (
          <TableSkeleton rows={5} columns={7} />
        ) : isError ? (
          <div className="px-5 py-10 text-center">
            <p className="text-muted-foreground text-sm">
              Les commandes n’ont pas pu être chargées.
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="text-primary mt-2 cursor-pointer text-sm font-semibold hover:underline"
            >
              Réessayer
            </button>
          </div>
        ) : (
          <>
            <DataTable
              caption="Commandes des lecteurs"
              className="rounded-none border-0"
              head={
                <>
                  <th scope="col">#</th>
                  {sortableHeader("orderNumber", "Commande")}
                  <th scope="col">Client</th>
                  {sortableHeader("createdAt", "Date")}
                  {sortableHeader("totalAmount", "Total", "text-right!")}
                  <th scope="col">Statut</th>
                  <th scope="col" className="text-right!">
                    Actions
                  </th>
                </>
              }
            >
              {orders.length === 0 ? (
                <DataRowFull colSpan={7}>
                  {statusFilter || search
                    ? "Aucune commande ne correspond à ces critères."
                    : "Aucune commande pour le moment."}
                </DataRowFull>
              ) : (
                orders.map((order) => (
                  <DataRow
                    key={order.id}
                    className={pendingId === order.id ? "opacity-55" : undefined}
                  >
                    <td>
                      <IdCell id={order.id} />
                    </td>
                    <td className="text-secondary tnum font-medium">
                      {order.orderNumber}
                    </td>
                    <td>
                      <p className="text-secondary">
                        {order.user.firstName} {order.user.lastName ?? ""}
                      </p>
                      <p className="type-secondary">{order.user.email}</p>
                    </td>
                    <td className="text-muted-foreground tnum whitespace-nowrap">
                      {formatDateTime(order.createdAt)}
                    </td>
                    <td className="text-secondary tnum text-right font-semibold">
                      {formatPrice(order.totalAmount)}
                    </td>
                    <td>
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td>
                      <div className="flex justify-end">
                        <DataTableActionMenu
                          triggerLabel={`Actions — commande ${order.orderNumber}`}
                          actions={[
                            ...(allowedTransitions(order.status).length > 0
                              ? [
                                  {
                                    type: "label" as const,
                                    label: "Faire évoluer",
                                  },
                                  ...allowedTransitions(order.status).map((status) => ({
                                    label: orderStatusLabel(status),
                                    disabled: statusMutation.isPending,
                                    onSelect: () => {
                                      setPendingId(order.id);
                                      statusMutation.mutate({
                                        id: order.id,
                                        status,
                                      });
                                    },
                                  })),
                                  { type: "separator" as const },
                                ]
                              : []),
                            {
                              label: "Gérer",
                              icon: Pencil,
                              href: `/commandes/${order.id}`,
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </DataRow>
                ))
              )}
            </DataTable>
            {data && (
              <AdminPagination
                page={data.meta.page}
                totalPages={data.meta.totalPages}
                perPage={data.meta.perPage}
                total={data.meta.total}
                noun="Commande"
                feminine
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </AdminTablePanel>
    </div>
  );
}

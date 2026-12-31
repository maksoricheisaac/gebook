"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck } from "lucide-react";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { OrderStatusBadge } from "@/src/components/orders/order-status-badge";
import { adminFetch } from "@/src/lib/api/admin-api";
import { activityActionLabel } from "@gebook/shared/domain/activity-log";
import type { AdminOrderSummary, Paginated } from "@gebook/shared/domain/api-types";
import { Button } from "@gebook/shared/ui/button";
import { formatDateTime, formatPrice } from "@gebook/shared/utils/format";
import type { WorkStats } from "@/src/components/admin/works/work-create.schema";

interface ActivityEntry {
  id: string;
  action: string;
  userName: string | null;
  userEmail: string | null;
  createdAt: string;
}

/**
 * Œuvres en attente de relecture — bandeau « à traiter » du document validé.
 *
 * Le document en affiche deux : les œuvres en relecture et les « paiements à
 * vérifier ». Le second n'est pas construit : aucun contrôleur
 * `admin/payments` n'existe (tâche B20), et le nombre de transactions en
 * souffrance n'est donc lisible nulle part. Un bandeau d'alerte faux est pire
 * qu'un bandeau absent.
 */
export function WorksToReview() {
  const { data } = useQuery({
    queryKey: ["admin", "works", "stats"],
    queryFn: () => adminFetch<WorkStats>("/works/stats"),
  });

  const count = data?.submitted ?? 0;
  if (count === 0) return null;

  return (
    <div
      className="border-border bg-card rounded-card mb-6 flex flex-wrap items-center justify-between gap-4 border p-5"
      role="status"
    >
      <div className="flex items-start gap-3">
        <BookOpenCheck aria-hidden className="text-accent-strong mt-0.5 size-5" />
        <div>
          <p className="type-field text-secondary">
            {count === 1 ? "1 œuvre en relecture" : `${count} œuvres en relecture`}
          </p>
          <p className="type-secondary mt-0.5">
            Soumises par leur auteur ou leur éditeur, en attente d’une décision.
          </p>
        </div>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href="/oeuvres?statut=en-relecture">Relire</Link>
      </Button>
    </div>
  );
}

/**
 * Dernières commandes et activité récente — les deux panneaux de pied du
 * tableau de bord du document.
 *
 * Les deux lisent des routes qui existent déjà : `GET /admin/orders` et
 * `GET /admin/logs`. Le document met le titre du livre sous la référence ;
 * `AdminOrderSummary` ne le porte pas — la ligne s'arrête donc au client, au
 * montant et au statut, et la référence mène au détail, où les titres sont.
 */
export function PlatformRecentPanels() {
  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <RecentOrders />
      <RecentActivity />
    </div>
  );
}

function RecentOrders() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "orders", "recent"],
    queryFn: () => adminFetch<Paginated<AdminOrderSummary>>("/orders?perPage=6"),
  });

  const orders = data?.data ?? [];

  return (
    <AdminPanel
      title="Dernières commandes"
      actions={
        <Button asChild variant="ghost" size="sm">
          <Link href="/commandes">Tout voir</Link>
        </Button>
      }
    >
      {isLoading ? (
        <p className="type-secondary">Chargement…</p>
      ) : isError ? (
        <RetryLine label="Les dernières commandes" onRetry={() => void refetch()} />
      ) : orders.length === 0 ? (
        <p className="type-secondary">Aucune commande pour le moment.</p>
      ) : (
        <ul className="divide-border divide-y">
          {orders.map((order) => (
            <li
              key={order.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <Link
                  href={`/commandes/${order.id}`}
                  className="text-secondary hover:text-accent-strong type-secondary font-medium"
                >
                  {order.orderNumber}
                </Link>
                <p className="type-secondary truncate">
                  {order.user.firstName}
                  {order.user.lastName === null ? "" : ` ${order.user.lastName}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-secondary tnum type-secondary">
                  {formatPrice(order.totalAmount)}
                </span>
                <OrderStatusBadge status={order.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </AdminPanel>
  );
}

function RecentActivity() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "logs", "recent"],
    queryFn: () => adminFetch<Paginated<ActivityEntry>>("/logs?perPage=6"),
  });

  const entries = data?.data ?? [];

  return (
    <AdminPanel
      title="Activité récente"
      actions={
        <Button asChild variant="ghost" size="sm">
          <Link href="/logs">Tout voir</Link>
        </Button>
      }
    >
      {isLoading ? (
        <p className="type-secondary">Chargement…</p>
      ) : isError ? (
        <RetryLine label="Le journal d’activité" onRetry={() => void refetch()} />
      ) : entries.length === 0 ? (
        <p className="type-secondary">Aucun événement enregistré.</p>
      ) : (
        <ol className="space-y-3">
          {entries.map((entry) => (
            <li key={entry.id}>
              <p className="text-secondary type-secondary">
                {activityActionLabel(entry.action)}
              </p>
              <p className="type-secondary">
                {formatDateTime(entry.createdAt)}
                {entry.userName !== null && ` · ${entry.userName}`}
              </p>
            </li>
          ))}
        </ol>
      )}
    </AdminPanel>
  );
}

function RetryLine({ label, onRetry }: { label: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="type-secondary">{label} n’a pas pu être chargé.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Réessayer
      </Button>
    </div>
  );
}

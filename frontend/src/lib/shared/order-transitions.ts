/**
 * Règles d'affichage et transitions proposées sur les statuts de commande.
 *
 * Séparé du composant React `<OrderStatusBadge />` pour garder `src/lib/`
 * dépourvu de JSX et réutilisable partout (serveur et client).
 */

export type OrderStatusTone = "neutral" | "info" | "success" | "warning" | "danger";

const STATUS_TONES: Record<string, OrderStatusTone> = {
  pending: "warning",
  awaiting_payment: "warning",
  paid: "success",
  processing: "info",
  shipped: "info",
  delivered: "success",
  cancelled: "neutral",
  refunded: "neutral",
  failed: "danger",
};

export function orderStatusTone(status: string): OrderStatusTone {
  return STATUS_TONES[status] ?? "neutral";
}

/** Commandes encore payables : le lien mène alors au règlement, pas au détail. */
export const PAYABLE_STATUSES = ["pending", "awaiting_payment", "failed"];

export function isPayable(status: string): boolean {
  return PAYABLE_STATUSES.includes(status);
}

/**
 * Graphe structurel des transitions, tel que `assertOrderTransitionAllowed()`
 * le voit côté API (`backend/src/modules/orders/order-status.ts`) — voir
 * `BLOCKED_DIRECT_TARGETS` pour les cibles réservées au webhook/remboursement.
 */
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  pending: ["awaiting_payment", "cancelled"],
  awaiting_payment: ["paid", "failed", "cancelled"],
  paid: ["processing", "refunded"],
  processing: ["shipped", "refunded"],
  shipped: ["delivered", "refunded"],
  delivered: ["refunded"],
  cancelled: [],
  failed: ["awaiting_payment"],
  refunded: [],
};

const BLOCKED_DIRECT_TARGETS = new Set(["paid", "refunded"]);

export function allowedTransitions(status: string): string[] {
  return (ALLOWED_TRANSITIONS[status] ?? []).filter(
    (next) => !BLOCKED_DIRECT_TARGETS.has(next),
  );
}

/** Une commande est remboursable si son statut peut structurellement atteindre `refunded`. */
export function canRefund(status: string): boolean {
  return (ALLOWED_TRANSITIONS[status] ?? []).includes("refunded");
}

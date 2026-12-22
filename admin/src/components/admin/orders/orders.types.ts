import { ORDER_STATUS_LABELS } from "@gebook/shared/domain/order-status-labels";

/**
 * Types et constantes du module Commandes du back-office.
 *
 * Un `.types.ts` et non un `.schema.ts` : aucun écran de ce dossier ne porte
 * de formulaire — le changement de statut est une liste déroulante, le
 * remboursement un bouton — il n'y a donc pas de schéma de validation à
 * extraire. Même choix que `payments/payment-providers.types.ts` et
 * `payouts/payouts.types.ts`.
 */

/**
 * Compteurs calculés en base, indépendants du filtre appliqué au tableau :
 * sinon « Payées » tomberait à zéro dès qu'on filtre sur « En attente ». Ils
 * ne sont pas non plus plafonnés à `ORDER_PER_PAGE`, contrairement à une page
 * de liste.
 */
export interface OrderStats {
  total: number;
  paid: number;
  pending: number;
  cancelled: number;
}

export type OrderSortField = "orderNumber" | "createdAt" | "totalAmount";
export type OrderSortDirection = "asc" | "desc";

export const ORDER_PER_PAGE = 20;

/** Statuts proposés au filtre, dans l'ordre du cycle de vie d'une commande. */
export const ORDER_STATUS_OPTIONS = Object.keys(ORDER_STATUS_LABELS);

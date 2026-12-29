import { cookies } from "next/headers";
import { apiFetch } from "@/src/lib/server/api";
import type { PaymentChannel, Payment } from "@gebook/shared/domain/payment-shared";
import type { OrderItem } from "@gebook/shared/domain/api-types";
import { fetchMyOrders } from "@/src/lib/server/orders";
import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";

/**
 * Lecture des tentatives de paiement d'une commande, côté serveur — même
 * raisonnement que `orders.ts` : le cookie de session doit être relayé
 * explicitement à l'API à chaque appel.
 */

export {
  isPaymentInFlight,
  PAYMENT_STATUS_LABELS,
  paymentStatusLabel,
  SIMULATION_PROVIDER_CODE,
  type Payment,
  type PaymentChannel,
} from "@gebook/shared/domain/payment-shared";

export async function fetchOrderPayments(orderNumber: string): Promise<Payment[]> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  return apiFetch<Payment[]>(`/orders/${encodeURIComponent(orderNumber)}/payments`, {
    headers: token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : {},
    revalidate: 0,
  });
}

/** Une tentative de paiement rattachée à la commande qui l'a produite. */
export interface PaymentWithOrder {
  payment: Payment;
  orderNumber: string;
  orderStatus: string;
  /** De quoi nommer le livre réglé : `PaymentResponse` ne le porte pas. */
  items: OrderItem[];
}

export interface MyPayments {
  /** De la tentative la plus récente à la plus ancienne. */
  entries: PaymentWithOrder[];
  /** Nombre de commandes réellement parcourues. */
  ordersCovered: number;
  /** Nombre total de commandes du lecteur, tel que l'API le compte. */
  ordersTotal: number;
  /**
   * Vrai si toutes les commandes du compte ont été parcourues — et donc si les
   * totaux affichés portent sur la totalité des paiements.
   */
  complete: boolean;
}

/** `ListOrdersQuery` plafonne `perPage` à 100 : au-delà, l'API refuse. */
const ORDERS_SCAN_LIMIT = 100;

/**
 * Tous les paiements du lecteur, reconstitués depuis ses commandes.
 *
 * **Il n'existe aucune route « mes paiements »** : `payments` n'expose, côté
 * lecteur, que les tentatives d'une commande donnée
 * (`GET /orders/:orderNumber/payments`). L'écran du document validé demande une
 * liste unifiée ; elle est donc assemblée ici, une requête par commande.
 *
 * Ce que ce montage garantit, et ce qu'il ne garantit pas :
 *
 * - il ne lit que des commandes qui appartiennent au lecteur — l'API refuse les
 *   autres, et aucun droit n'est accordé ni supposé ici ;
 * - il n'est **exhaustif que si** `complete` est vrai. Au-delà de cent
 *   commandes, les plus anciennes ne sont pas parcourues, et la page doit le
 *   dire plutôt que présenter un total partiel comme un total.
 *
 * Son coût — jusqu'à cent requêtes — est la raison pour laquelle une route
 * `GET /payments/me` est proposée en tâche backend (voir
 * `docs/REFONTE_DESIGN_VALIDE.md` §4). Il reste tenable parce qu'un lecteur a
 * quelques commandes, pas quelques milliers.
 */
export async function fetchMyPayments(): Promise<MyPayments> {
  const orders = await fetchMyOrders(1, ORDERS_SCAN_LIMIT);

  const grouped = await Promise.all(
    orders.data.map(async (order) => {
      // Une commande dont les tentatives sont illisibles ne doit pas faire
      // disparaître les autres : elle n'apporte simplement aucune ligne.
      const payments = await fetchOrderPayments(order.orderNumber).catch(() => []);
      return payments.map((payment) => ({
        payment,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        items: order.items,
      }));
    }),
  );

  const entries = grouped
    .flat()
    .sort((a, b) => b.payment.createdAt.localeCompare(a.payment.createdAt));

  return {
    entries,
    ordersCovered: orders.data.length,
    ordersTotal: orders.meta.total,
    complete: orders.meta.total <= orders.data.length,
  };
}

/**
 * Opérateurs Mobile Money proposables, tels que le prestataire les déclare.
 *
 * Une panne du prestataire ne doit pas empêcher d'afficher la page de
 * règlement : la liste revient alors vide et l'écran le dit, au lieu de faire
 * échouer le rendu complet de la commande.
 */
export async function fetchPaymentChannels(): Promise<PaymentChannel[]> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  try {
    return await apiFetch<PaymentChannel[]>(`/payments/channels`, {
      headers: token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : {},
      revalidate: 0,
    });
  } catch {
    return [];
  }
}

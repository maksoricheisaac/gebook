import { cookies } from "next/headers";
import { apiFetch } from "@/src/lib/server/api";
import type { PaymentChannel, Payment } from "@gebook/shared/domain/payment-shared";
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

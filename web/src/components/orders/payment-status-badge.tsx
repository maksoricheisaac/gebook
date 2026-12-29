import { Badge } from "@gebook/shared/ui/badge";
import {
  paymentStatusLabel,
  paymentStatusTone,
} from "@gebook/shared/domain/payment-shared";

/**
 * Représentation visuelle du statut d'une tentative de paiement — pendant
 * d'`<OrderStatusBadge />`.
 *
 * La teinte ne porte jamais l'information seule : le libellé est toujours écrit,
 * et le `Badge` d'état ajoute une pastille.
 */
export function PaymentStatusBadge({ status }: { status: string }) {
  return <Badge variant={paymentStatusTone(status)}>{paymentStatusLabel(status)}</Badge>;
}

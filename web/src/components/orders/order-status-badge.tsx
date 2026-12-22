import { Badge } from "@/src/components/ui/badge";
import { orderStatusLabel } from "@gebook/shared/domain/order-status-labels";
import { orderStatusTone } from "@gebook/shared/domain/order-transitions";

/**
 * Représentation visuelle d'un statut de commande.
 *
 * La teinte ne porte jamais l'information seule : le libellé est toujours écrit,
 * et le `Badge` d'état ajoute une pastille.
 */
export function OrderStatusBadge({ status }: { status: string }) {
  return <Badge variant={orderStatusTone(status)}>{orderStatusLabel(status)}</Badge>;
}

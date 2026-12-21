import { Badge } from "@/src/components/ui/badge";
import { orderStatusLabel } from "@/src/lib/shared/order-status-labels";
import { orderStatusTone } from "@/src/lib/shared/order-transitions";

/**
 * Représentation visuelle d'un statut de commande.
 *
 * La teinte ne porte jamais l'information seule : le libellé est toujours écrit,
 * et le `Badge` d'état ajoute une pastille.
 */
export function OrderStatusBadge({ status }: { status: string }) {
  return <Badge variant={orderStatusTone(status)}>{orderStatusLabel(status)}</Badge>;
}

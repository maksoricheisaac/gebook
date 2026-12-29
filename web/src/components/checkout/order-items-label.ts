import { formatTypeLabel } from "@gebook/shared/utils/format";

/**
 * Désignation des articles d'une commande, pour le rappel « Livre » des écrans
 * de paiement.
 *
 * Le document validé montre « Les Eaux du Kouilou, EPUB » : un titre et son
 * format. Une commande en porte parfois plusieurs, et les énumérer tous
 * déborderait la ligne. Au-delà de deux, le décompte remplace la liste — il
 * reste exact, là où une liste tronquée laisserait croire que la commande
 * s'arrête au deuxième titre.
 */
export function orderItemsLabel(
  items: readonly { workTitle: string; formatType: string; quantity: number }[],
): string {
  if (items.length === 0) return "—";

  if (items.length <= 2) {
    return items
      .map((item) => {
        const base = `${item.workTitle}, ${formatTypeLabel(item.formatType)}`;
        return item.quantity > 1 ? `${base} (× ${item.quantity})` : base;
      })
      .join(" · ");
  }

  const total = items.reduce((sum, item) => sum + item.quantity, 0);
  return `${items.length} ouvrages, ${total} article${total > 1 ? "s" : ""}`;
}

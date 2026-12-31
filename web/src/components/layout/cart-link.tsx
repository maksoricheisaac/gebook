"use client";

import Link from "next/link";
import { ShoppingCart } from "lucide-react";

import { useCart } from "@/src/components/providers/cart-provider";

/**
 * Lien panier de l'en-tête public (mission — Tâche 4).
 *
 * Composant client isolé (plutôt que le badge dans `SiteHeader` directement)
 * pour la même raison que `SearchField` : `SiteHeader` reste un
 * composant serveur, seul ce qui a réellement besoin d'état client l'est.
 */
export function CartLink() {
  const { itemCount } = useCart();

  return (
    <Link
      href="/cart"
      aria-label={
        itemCount > 0
          ? `Panier, ${itemCount} article${itemCount > 1 ? "s" : ""}`
          : "Panier"
      }
      className="hover:bg-paper-100 text-secondary relative inline-flex size-11 items-center justify-center rounded-field transition-colors duration-[var(--duration-fast)] sm:size-10"
    >
      <ShoppingCart aria-hidden className="size-5" />
      {itemCount > 0 && (
        <span
          aria-hidden
          className="bg-primary text-primary-foreground tnum absolute -top-1 -right-1 grid min-w-4.5 place-items-center rounded-full px-1 text-xs font-semibold leading-4.5"
        >
          {itemCount > 99 ? "99+" : itemCount}
        </span>
      )}
    </Link>
  );
}

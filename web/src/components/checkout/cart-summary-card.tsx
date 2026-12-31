"use client";

import { useCart } from "@/src/components/providers/cart-provider";
import { Skeleton } from "@gebook/shared/ui/states";
import {
  cartTotal,
  groupByTenant,
  type CartLine,
} from "@gebook/shared/domain/cart-shared";
import { formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";
import { resolveAssetUrl } from "@gebook/shared/utils/assets";

/**
 * Colonne « Votre commande » du tunnel d'achat, avant que la commande existe.
 *
 * Partagée par l'étape 1 (récapitulatif) et l'étape 2 (identification) : le
 * document validé montre le même encadré aux deux endroits, et c'est ce qui
 * permet de s'identifier sans perdre de vue ce qu'on est en train d'acheter.
 *
 * Les montants viennent du panier, donc du navigateur : ce sont des aperçus.
 * `POST /orders` recalcule tout depuis la base (règle métier n° 12). La ligne
 * « Frais » du document n'y figure pas — aucune commande n'existe encore, donc
 * aucun frais n'a été calculé.
 */
export function CartSummaryCard({
  /** Boutons de l'étape, quand l'étape en propose. */
  actions,
}: {
  actions?: React.ReactNode;
}) {
  const cart = useCart();

  if (!cart.isHydrated) {
    return <Skeleton className="h-56 w-full" />;
  }

  if (cart.lines.length === 0) {
    return null;
  }

  const total = cartTotal(cart.lines);
  const single = cart.lines.length === 1 ? cart.lines[0]! : null;
  const tenantCount = groupByTenant(cart.lines).length;
  const hasDigital = cart.lines.some((line) => line.deliveryType === "digital_download");
  const hasPhysical = cart.lines.some((line) => line.deliveryType !== "digital_download");

  return (
    <div className="border-border bg-card rounded-card border p-6">
      <h2 className="type-panel text-secondary">Votre commande</h2>

      {single ? (
        <ArticleIdentity line={single} />
      ) : (
        <p className="text-muted-foreground mt-4 text-sm">
          {cart.itemCount} article{cart.itemCount > 1 ? "s" : ""} de {tenantCount} éditeur
          {tenantCount > 1 ? "s" : ""}.
        </p>
      )}

      <dl className="border-border mt-5 space-y-2.5 border-t pt-5 text-sm">
        <div className="text-muted-foreground flex items-baseline justify-between gap-3">
          <dt>{single ? "Prix du livre" : "Sous-total"}</dt>
          <dd className="tnum">{formatPrice(total)}</dd>
        </div>
        <div className="border-border flex items-baseline justify-between gap-3 border-t pt-2.5">
          <dt className="text-secondary font-semibold">Total à payer</dt>
          <dd className="font-heading text-secondary tnum text-xl font-semibold">
            {formatPrice(total)}
          </dd>
        </div>
      </dl>

      {actions && <div className="mt-5 grid gap-3">{actions}</div>}

      {/*
       * Ces lignes disent ce que le serveur fait, et seulement pour les
       * articles concernés : à la confirmation du paiement, le webhook
       * n'inscrit dans `reader_library` que les formats `digital_download`
       * (`payment-webhook.service.ts`). Promettre une bibliothèque sous un
       * broché serait annoncer un téléchargement qui ne viendra jamais.
       */}
      <ul className="type-secondary mt-5 space-y-1.5">
        {hasDigital && (
          <li>Accessible dans votre bibliothèque après confirmation du paiement.</li>
        )}
        {hasPhysical && (
          <li>Les exemplaires imprimés sont préparés par le vendeur, puis remis.</li>
        )}
        <li>Reçu envoyé par e-mail.</li>
      </ul>
    </div>
  );
}

/** Identité de l'article : couverture, titre, auteur, format choisi. */
function ArticleIdentity({ line }: { line: CartLine }) {
  const cover = resolveAssetUrl(line.coverPath);

  return (
    <div className="mt-5 flex gap-4">
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- vignette de récapitulatif, pas d'optimisation nécessaire
        <img
          src={cover}
          alt=""
          className="ring-border bg-paper-100 rounded-cover h-24 w-16 shrink-0 object-cover ring-1"
        />
      ) : (
        <span
          aria-hidden
          className="bg-paper-200 text-ink-500 rounded-cover grid h-24 w-16 shrink-0 place-items-center text-xs"
        >
          —
        </span>
      )}
      <div className="min-w-0">
        <p className="text-secondary text-sm font-semibold text-pretty">
          {line.workTitle}
        </p>
        <p className="type-secondary mt-1">{line.authorName}</p>
        <p className="type-secondary">
          {line.formatLabel ?? formatTypeLabel(line.formatType)}
        </p>
      </div>
    </div>
  );
}

import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";

import { AccountShell } from "@/src/components/account/account-shell";
import { Pagination } from "@/src/components/catalog/pagination";
import { IdCell } from "@gebook/shared/ui/id-cell";
import { Button } from "@gebook/shared/ui/button";
import { EmptyState } from "@gebook/shared/ui/states";
import { OrderStatusBadge } from "@/src/components/orders/order-status-badge";
import { requireUser } from "@/src/lib/server/auth";
import { fetchMyOrders, type Order } from "@/src/lib/server/orders";
import { isPayable } from "@gebook/shared/domain/order-transitions";
import { formatDate, formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes commandes",
  robots: { index: false, follow: false },
};

/** Grille commune à l'en-tête et aux lignes : les colonnes doivent s'aligner. */
const COLUMNS =
  "lg:grid lg:grid-cols-[4rem_minmax(0,1fr)_10rem_8rem_7rem_6.5rem_6rem] lg:items-center lg:gap-3";

/**
 * « Mes commandes » du document validé : le détail et le statut de chaque achat,
 * en colonnes alignées.
 *
 * Une seule liste dans le document, pas deux rendus : les colonnes s'alignent à
 * partir de `lg` grâce à une grille partagée avec l'en-tête, et s'empilent en
 * dessous. Dupliquer un tableau et une liste de fiches aurait doublé le balisage
 * — et donc les occasions de les laisser diverger.
 *
 * Les filtres « Toutes / Confirmées / En attente / Annulées » et le champ
 * « Référence ou titre » du document ne sont pas construits : `ListOrdersQuery`
 * n'ouvre `status` et `q` qu'à l'administration (`AdminListOrdersQuery`), et un
 * filtre qui ne porterait que sur la page affichée mentirait dès la deuxième.
 * Voir `docs/REFONTE_DESIGN_VALIDE.md` §4.
 */
export default async function MyOrdersPage(props: PageProps<"/mes-commandes">) {
  const user = await requireUser("/mes-commandes");

  const searchParams = await props.searchParams;
  const pageParam = Array.isArray(searchParams.page)
    ? searchParams.page[0]
    : searchParams.page;
  const page = Math.max(1, Number(pageParam) || 1);

  const orders = await fetchMyOrders(page);

  return (
    <AccountShell
      user={user}
      title="Mes commandes"
      description="Le détail et le statut de chaque achat."
    >
      {orders.data.length === 0 ? (
        <EmptyState
          title="Aucune commande pour le moment"
          description="Dès que vous passerez une commande, elle apparaîtra ici avec son numéro, son contenu et son statut."
        >
          <Button asChild>
            <Link href="/livres">Parcourir le catalogue</Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="border-border rounded-card overflow-hidden border">
            <div
              aria-hidden
              className={`bg-paper-100 border-border type-overline text-muted-foreground hidden border-b px-5 py-3 ${COLUMNS}`}
            >
              <span>#</span>
              <span>Livre</span>
              <span>Référence</span>
              <span>Date</span>
              <span className="text-right">Montant</span>
              <span>Statut</span>
              <span />
            </div>

            <ul className="divide-border divide-y">
              {orders.data.map((order) => (
                <li key={order.id}>
                  <OrderRow order={order} />
                </li>
              ))}
            </ul>
          </div>

          <p className="type-meta mt-4">
            {orders.data.length} commande{orders.data.length > 1 ? "s" : ""} sur{" "}
            {orders.meta.total}
          </p>
        </>
      )}

      <Pagination
        page={orders.meta.page}
        totalPages={orders.meta.totalPages}
        perPage={orders.meta.perPage}
        total={orders.meta.total}
        noun="Commande"
        feminine
        buildHref={(targetPage) =>
          targetPage > 1 ? `/mes-commandes?page=${targetPage}` : "/mes-commandes"
        }
      />
    </AccountShell>
  );
}

/**
 * Une commande.
 *
 * La ligne entière est cliquable et mène au détail — y compris pour une commande
 * encore à régler : c'est là que le suivi, les tentatives et le bouton de
 * règlement se trouvent. Le libellé de l'action change tout de même, parce que
 * « Consulter » et « Régler » n'appellent pas le même geste.
 */
function OrderRow({ order }: { order: Order }) {
  const payable = isPayable(order.status);
  const extra = order.items.length - 1;

  return (
    <Link
      href={`/mes-commandes/${order.orderNumber}`}
      className={`hover:bg-paper-100/70 flex flex-col gap-2 px-5 py-4 transition-colors duration-[var(--duration-fast)] ${COLUMNS}`}
    >
      <IdCell id={order.id} />

      <span className="min-w-0">
        <span className="text-secondary block leading-snug font-semibold">
          {order.items[0]?.workTitle ?? "Commande"}
        </span>
        <span className="type-secondary block">
          {order.items[0] && formatTypeLabel(order.items[0].formatType)}
          {extra > 0 &&
            ` · et ${extra} autre${extra > 1 ? "s" : ""} article${extra > 1 ? "s" : ""}`}
        </span>
      </span>

      <span className="type-meta tnum lg:text-muted-foreground lg:text-sm">
        {order.orderNumber}
      </span>

      <span className="type-meta lg:text-muted-foreground lg:text-sm">
        {formatDate(order.createdAt)}
      </span>

      <span className="text-secondary tnum text-sm font-semibold lg:text-right">
        {formatPrice(order.totalAmount)}
      </span>

      <span>
        <OrderStatusBadge status={order.status} />
      </span>

      <span className="text-primary inline-flex items-center gap-1 text-sm font-semibold lg:justify-self-end">
        {payable ? "Régler" : "Consulter"}
        <ArrowRight aria-hidden className="size-4" />
      </span>
    </Link>
  );
}

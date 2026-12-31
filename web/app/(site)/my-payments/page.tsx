import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";

import { AccountShell } from "@/src/components/account/account-shell";
import { PaymentStatusBadge } from "@/src/components/orders/payment-status-badge";
import { Button } from "@gebook/shared/ui/button";
import { IdCell } from "@gebook/shared/ui/id-cell";
import { EmptyState } from "@gebook/shared/ui/states";
import { requireUser } from "@/src/lib/server/auth";
import { fetchMyPayments, type PaymentWithOrder } from "@/src/lib/server/payments";
import { orderItemsLabel } from "@/src/components/checkout/order-items-label";
import {
  effectivePaymentStatus,
  paymentTotals,
} from "@gebook/shared/domain/payment-totals";
import { formatDate, formatPrice } from "@gebook/shared/utils/format";
import { cn } from "@gebook/shared/utils/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes paiements",
  robots: { index: false, follow: false },
};

/**
 * « Mes paiements » du document validé — toutes les transactions, y compris
 * celles qui n'ont pas abouti.
 *
 * Aucune route ne rend les paiements d'un lecteur : la liste est reconstituée
 * depuis ses commandes (`fetchMyPayments()`, qui porte le détail et la limite
 * de ce montage). Quand toutes les commandes n'ont pas pu être parcourues, la
 * page le dit — un total partiel présenté comme un total serait exactement la
 * « statistique fictive » que la mission interdit.
 */
export default async function MyPaymentsPage() {
  const user = await requireUser("/my-payments");
  const { entries, ordersCovered, ordersTotal, complete } = await fetchMyPayments();

  /*
   * Chaque tentative est lue à la lumière de sa commande : une tentative restée
   * `pending` sur une commande annulée n'attend plus rien, et la compter dans
   * « À vérifier » afficherait un montant que personne n'ira vérifier.
   */
  const totals = paymentTotals(
    entries.map((entry) => ({
      ...entry.payment,
      status: effectivePaymentStatus(entry.payment, entry.orderStatus),
    })),
  );

  return (
    <AccountShell
      user={user}
      title="Mes paiements"
      description={
        complete
          ? "Toutes vos transactions, y compris celles qui n’ont pas abouti."
          : `Transactions de vos ${ordersCovered} commandes les plus récentes, sur ${ordersTotal}.`
      }
    >
      {entries.length === 0 ? (
        <EmptyState
          title="Aucune transaction pour le moment"
          description="Les règlements de vos commandes, aboutis ou non, apparaîtront ici avec leur montant et leur issue."
        >
          <Button asChild>
            <Link href="/books">Parcourir le catalogue</Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          <dl className="mb-8 grid gap-4 sm:grid-cols-3">
            <Tile
              label="Total réglé"
              value={formatPrice(totals.settled)}
              hint={`${totals.settledCount} ${plural(totals.settledCount, "paiement réussi", "paiements réussis")}`}
            />
            <Tile
              label="À vérifier"
              value={formatPrice(totals.inFlight)}
              hint={`${totals.inFlightCount} ${plural(totals.inFlightCount, "transaction en cours", "transactions en cours")}`}
              emphasis={totals.inFlightCount > 0}
            />
            <Tile
              label="Non abouti"
              value={formatPrice(totals.unsettled)}
              hint={
                totals.unsettledCount === 0
                  ? "aucune tentative sans suite"
                  : "aucun montant débité"
              }
            />
          </dl>

          <ul className="divide-border border-border rounded-card divide-y border">
            {entries.map((entry) => (
              <li key={entry.payment.id}>
                <PaymentRow entry={entry} />
              </li>
            ))}
          </ul>

          <p className="type-meta mt-4">
            {entries.length} {plural(entries.length, "transaction", "transactions")}
            {complete
              ? ` sur ${ordersTotal} ${plural(ordersTotal, "commande", "commandes")}`
              : ` sur vos ${ordersCovered} commandes les plus récentes`}
          </p>
        </>
      )}
    </AccountShell>
  );
}

function PaymentRow({ entry }: { entry: PaymentWithOrder }) {
  const { payment, orderNumber, orderStatus, items } = entry;

  return (
    <Link
      href={`/my-payments/${orderNumber}/${payment.id}`}
      className="hover:bg-paper-100/70 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 transition-colors duration-[var(--duration-fast)] sm:px-5"
    >
      {/*
       * L'identifiant de la transaction ouvre la ligne, comme la colonne « # »
       * des tableaux d'administration : c'est lui que le support demande quand
       * un règlement est contesté, et il doit être lisible sans ouvrir le
       * détail.
       */}
      <span className="w-20 shrink-0">
        <IdCell id={payment.id} />
      </span>

      {/*
       * `basis-full` sous `sm` : à 390 px, l'identifiant, l'étiquette d'état
       * et le montant occupent toute la ligne, et le titre — seul élément
       * `min-w-0` — se réduisait à 7 px, soit une colonne de lettres coupées.
       * Il prend donc sa propre ligne sur un téléphone.
       */}
      <span className="min-w-0 flex-1 basis-full sm:basis-0">
        <span className="text-secondary block text-sm leading-snug font-semibold">
          {orderItemsLabel(items)}
        </span>
        <span className="type-meta">
          {formatDate(payment.createdAt)} · commande{" "}
          <span className="tnum">{orderNumber}</span>
        </span>
      </span>

      <PaymentStatusBadge status={effectivePaymentStatus(payment, orderStatus)} />

      <span className="text-secondary tnum w-28 text-right text-sm font-semibold">
        {formatPrice(payment.paidAmount ?? payment.expectedAmount)}
      </span>

      <ArrowRight aria-hidden className="text-ink-300 size-4 shrink-0" />
    </Link>
  );
}

/**
 * Tuile de total.
 *
 * Volontairement sobre : trois tuiles colorées seraient le « tableau de bord
 * SaaS générique » que la mission écarte. Seule celle qui appelle une action —
 * une transaction encore en vol — prend du poids.
 */
function Tile({
  label,
  value,
  hint,
  emphasis = false,
}: {
  label: string;
  value: string;
  hint: string;
  emphasis?: boolean;
}) {
  return (
    <div
      /* La carte du système dans les deux cas ; l'accent ne se gagne pas une
         bordure de plus, il se marque par un filet d'or au-dessus du chiffre —
         une bordure complète en or ferait deux bords autour de la même carte. */
      className={cn("card-surface p-5", emphasis && "border-accent/50 border-t-2")}
    >
      <dt className="type-overline text-muted-foreground">{label}</dt>
      <dd className="mt-2">
        <span className="font-heading text-secondary tnum block text-2xl font-semibold">
          {value}
        </span>
        <span className="type-secondary">{hint}</span>
      </dd>
    </div>
  );
}

function plural(count: number, one: string, many: string): string {
  return count > 1 ? many : one;
}

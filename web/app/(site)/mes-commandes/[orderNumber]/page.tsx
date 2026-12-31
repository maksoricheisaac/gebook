import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangle, ArrowRight, Download } from "lucide-react";

import { AccountShell } from "@/src/components/account/account-shell";
import { BookCover } from "@/src/components/catalog/book-cover";
import { OrderStatusBadge } from "@/src/components/orders/order-status-badge";
import { OrderTimeline } from "@/src/components/orders/order-timeline";
import { PaymentStatusBadge } from "@/src/components/orders/payment-status-badge";
import { VerifyPaymentButton } from "@/src/components/orders/verify-payment-button";
import { Button } from "@gebook/shared/ui/button";
import { Panel } from "@gebook/shared/ui/panel";
import { ApiError } from "@/src/lib/server/api";
import { requireUser } from "@/src/lib/server/auth";
import {
  canDownload,
  fetchLibraryIndex,
  libraryKey,
  type LibraryEntry,
} from "@/src/lib/server/library";
import { fetchOrder, type Order } from "@/src/lib/server/orders";
import { fetchOrderPayments } from "@/src/lib/server/payments";
import { paymentStage, type PaymentStage } from "@gebook/shared/domain/checkout-state";
import { hasDigitalItem, orderTimeline } from "@gebook/shared/domain/order-timeline";
import { isPaymentInFlight, type Payment } from "@gebook/shared/domain/payment-shared";
import { effectivePaymentStatus } from "@gebook/shared/domain/payment-totals";
import { formatDate, formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Détail de ma commande",
  robots: { index: false, follow: false },
};

/**
 * « Commande — détail » et « Commande — en attente » du document validé.
 *
 * Ce sont deux maquettes mais un seul écran : la même commande dans deux états.
 * Les écrire séparément aurait garanti qu'ils divergent — ici, seul ce qui doit
 * différer diffère (le titre, l'avertissement, les actions), et l'état vient de
 * `paymentStage()`, la même fonction que le tunnel d'achat.
 *
 * Rien n'y est supposé : le suivi n'affiche que des horodatages réels, et
 * l'ouverture de l'accès en bibliothèque est **lue**, jamais déduite du fait
 * qu'une commande est réglée.
 */
export default async function OrderDetailPage(
  props: PageProps<"/mes-commandes/[orderNumber]">,
) {
  const { orderNumber } = await props.params;
  const user = await requireUser(`/mes-commandes/${orderNumber}`);

  const order = await loadOrder(orderNumber);
  const [payments, library] = await Promise.all([
    fetchOrderPayments(order.orderNumber),
    fetchLibraryIndex(),
  ]);

  const stage = paymentStage(order.status, payments);
  const digital = hasDigitalItem(order.items);

  /*
   * Les entrées de bibliothèque ouvertes par cette commande. `null` signifie
   * « bibliothèque illisible », pas « aucun accès » : les deux ne se disent pas
   * de la même façon au lecteur.
   */
  const granted =
    library === null
      ? null
      : order.items
          .map((item) => library.get(libraryKey(item.workTitle, item.formatType)))
          .filter((entry): entry is LibraryEntry => entry !== undefined);

  const steps = orderTimeline(
    {
      createdAt: order.createdAt,
      status: order.status,
      paidAt: order.paidAt,
      cancelledAt: order.cancelledAt,
      hasDigitalItem: digital,
    },
    payments,
    granted === null ? undefined : (granted[0]?.grantedAt ?? null),
  );

  /*
   * Une tentative n'est « en vol » que si la commande attend encore un
   * règlement. Sans cette lecture croisée, une commande annulée dont une
   * tentative est restée `pending` faute de réponse du prestataire annonçait
   * « En attente de règlement » et proposait de la vérifier — le défaut relevé
   * en recette, et la raison d'être d'`effectivePaymentStatus()`.
   */
  const inFlight = payments.find(
    (payment) =>
      isPaymentInFlight(payment) &&
      effectivePaymentStatus(payment, order.status) === payment.status,
  );
  const lastStatus = payments[0]
    ? effectivePaymentStatus(payments[0], order.status)
    : null;
  const downloadable = (granted ?? []).filter(canDownload);

  return (
    <AccountShell
      user={user}
      back={{
        href: "/mes-commandes",
        label: "Mes commandes",
        context: order.orderNumber,
      }}
      title={orderTitle(order.status, stage)}
      description={`${order.orderNumber}, passée le ${formatDate(order.createdAt)}`}
      actions={<OrderStatusBadge status={order.status} />}
    >
      {stage === "awaiting_customer" && (
        <section
          role="status"
          className="border-warning/40 bg-warning-muted/50 rounded-card mb-8 flex gap-4 border p-5"
        >
          <AlertTriangle
            aria-hidden
            className="text-warning-foreground mt-0.5 size-5 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-secondary font-semibold">
              Ne payez pas une seconde fois
            </h2>
            <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed text-pretty">
              L’opérateur n’a pas encore confirmé la transaction. Vous recevrez un e-mail
              dès qu’il l’aura fait ; « Vérifier maintenant » le lui demande sans
              attendre.
            </p>
          </div>
        </section>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:gap-10">
        <div className="min-w-0 space-y-8">
          <Panel title={order.items.length > 1 ? "Livres" : "Livre"}>
            <ul className="divide-border divide-y">
              {order.items.map((item) => (
                <li key={item.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  <span className="w-16 shrink-0">
                    <BookCover
                      title={item.workTitle}
                      authorName={item.authorName}
                      coverPath={coverOf(granted, item.workTitle, item.formatType)}
                      sizes="64px"
                    />
                  </span>
                  <span className="flex min-w-0 flex-1 items-start justify-between gap-4">
                    <span className="min-w-0">
                      <span className="text-secondary block leading-snug font-semibold">
                        {item.workTitle}
                      </span>
                      <span className="type-secondary block">{item.authorName}</span>
                      <span className="type-meta mt-1 block">
                        {formatTypeLabel(item.formatType)}
                        {item.quantity > 1 && ` · ×${item.quantity}`}
                      </span>
                    </span>
                    <span className="text-secondary tnum shrink-0 text-sm font-semibold">
                      {formatPrice(item.lineTotal)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Suivi">
            <OrderTimeline steps={steps} />
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Paiement">
            <dl className="space-y-3 text-sm">
              <Row label="Statut">
                {lastStatus ? (
                  <PaymentStatusBadge status={lastStatus} />
                ) : (
                  <span className="text-muted-foreground">Aucune tentative</span>
                )}
              </Row>
              {/*
               * Le document ajoute ici « Moyen » et « Transaction ». L'API ne les
               * expose volontairement pas : `PaymentResponse` écarte
               * `paymentMethod` et `providerTransactionId`, ce dernier parce que
               * le diffuser ne sert à rien au navigateur. Les lignes sont donc
               * absentes plutôt qu'inventées — voir REFONTE_DESIGN_VALIDE.md.
               */}
              <Row label="Prix des livres">
                <span className="tnum">{formatPrice(order.subtotal)}</span>
              </Row>
              {order.discountAmount !== "0.00" && (
                <Row label="Remise">
                  <span className="tnum">−{formatPrice(order.discountAmount)}</span>
                </Row>
              )}
              {order.deliveryFee !== "0.00" && (
                <Row label="Livraison">
                  <span className="tnum">{formatPrice(order.deliveryFee)}</span>
                </Row>
              )}
              <div className="border-border flex items-baseline justify-between gap-4 border-t pt-3">
                <dt className="text-secondary font-semibold">Total</dt>
                <dd className="text-secondary tnum font-semibold">
                  {formatPrice(order.totalAmount)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 grid gap-3">
              <OrderActions
                order={order}
                stage={stage}
                inFlight={inFlight}
                hasDownloadable={downloadable.length > 0}
              />
            </div>
          </Panel>

          {payments.length > 0 && (
            <Panel title="Tentatives">
              <ul className="divide-border divide-y">
                {payments.map((payment) => (
                  <li key={payment.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      href={`/mes-paiements/${order.orderNumber}/${payment.id}`}
                      className="hover:bg-paper-100/70 -mx-2 flex items-center justify-between gap-3 rounded-field px-2 py-1.5 transition-colors duration-[var(--duration-fast)]"
                    >
                      <span className="min-w-0">
                        <span className="type-meta block">
                          {formatDate(payment.createdAt)}
                        </span>
                        <span className="text-secondary tnum block text-sm font-semibold">
                          {formatPrice(payment.paidAmount ?? payment.expectedAmount)}
                        </span>
                      </span>
                      <PaymentStatusBadge
                        status={effectivePaymentStatus(payment, order.status)}
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {downloadable.length > 0 && (
            <Panel title="Vos fichiers">
              <ul className="space-y-2">
                {downloadable.map((entry) => (
                  <li key={entry.id}>
                    <Button asChild variant="outline" size="sm" className="w-full">
                      {/*
                       * Lien direct plutôt que Server Action : le navigateur doit
                       * recevoir un flux de fichier, pas naviguer vers une page.
                       */}
                      <a href={`/api/library/${entry.id}/download`} download>
                        <Download aria-hidden />
                        Télécharger · {formatTypeLabel(entry.formatType)}
                        <span className="sr-only"> — {entry.workTitle}</span>
                      </a>
                    </Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </AccountShell>
  );
}

/**
 * Titre de l'écran : c'est l'état du règlement qui le dicte, pas la route.
 *
 * Deux statuts de commande priment sur l'état du règlement, parce qu'ils disent
 * quelque chose de plus précis : « clôturée » n'apprend rien à qui vient de voir
 * « Annulée » sur la pastille.
 */
function orderTitle(orderStatus: string, stage: PaymentStage): string {
  if (orderStatus === "cancelled") return "Commande annulée";
  if (orderStatus === "refunded") return "Commande remboursée";
  return TITLES[stage];
}

const TITLES: Record<PaymentStage, string> = {
  succeeded: "Commande confirmée",
  initializing: "Paiement en cours d’initialisation",
  awaiting_customer: "Paiement en cours de vérification",
  failed: "Paiement échoué",
  cancelled: "Paiement abandonné",
  not_payable: "Commande clôturée",
  choose_method: "Commande en attente de règlement",
};

function OrderActions({
  order,
  stage,
  inFlight,
  hasDownloadable,
}: {
  order: Order;
  stage: PaymentStage;
  inFlight: Payment | undefined;
  hasDownloadable: boolean;
}) {
  if (inFlight) {
    return (
      <>
        <VerifyPaymentButton orderNumber={order.orderNumber} paymentId={inFlight.id} />
        <Button asChild variant="outline">
          <Link href="/contact">Contacter l’assistance</Link>
        </Button>
      </>
    );
  }

  if (stage === "succeeded") {
    return (
      <>
        {hasDownloadable && (
          <Button asChild>
            <Link href="/bibliotheque">Ouvrir ma bibliothèque</Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link href="/mes-paiements">
            Voir mes paiements
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </>
    );
  }

  if (stage === "choose_method" || stage === "failed" || stage === "cancelled") {
    return (
      <Button asChild>
        <Link href={`/paiement/${order.orderNumber}`}>Régler la commande</Link>
      </Button>
    );
  }

  return (
    <Button asChild variant="outline">
      <Link href="/contact">Contacter l’assistance</Link>
    </Button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="text-secondary text-right font-medium">{children}</dd>
    </div>
  );
}

/**
 * La couverture ne vient que de la bibliothèque : `OrderItemResponse` n'en
 * porte pas. Faute d'accès ouvert, `<BookCover />` rend son repli typographique
 * plutôt qu'un cadre vide.
 */
function coverOf(
  granted: LibraryEntry[] | null,
  workTitle: string,
  formatType: string,
): string | null {
  return (
    granted?.find(
      (entry) => entry.workTitle === workTitle && entry.formatType === formatType,
    )?.coverPath ?? null
  );
}

async function loadOrder(orderNumber: string): Promise<Order> {
  try {
    return await fetchOrder(orderNumber);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) {
      notFound();
    }
    throw error;
  }
}

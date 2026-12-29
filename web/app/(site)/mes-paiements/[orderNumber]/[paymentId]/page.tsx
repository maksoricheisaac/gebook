import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { AccountShell } from "@/src/components/account/account-shell";
import { OrderTimeline } from "@/src/components/orders/order-timeline";
import { PaymentStatusBadge } from "@/src/components/orders/payment-status-badge";
import { VerifyPaymentButton } from "@/src/components/orders/verify-payment-button";
import { Button } from "@gebook/shared/ui/button";
import { Panel } from "@gebook/shared/ui/panel";
import { ApiError } from "@/src/lib/server/api";
import { requireUser } from "@/src/lib/server/auth";
import { fetchOrder } from "@/src/lib/server/orders";
import { fetchOrderPayments } from "@/src/lib/server/payments";
import { orderItemsLabel } from "@/src/components/checkout/order-items-label";
import { paymentTimeline } from "@gebook/shared/domain/order-timeline";
import { isPaymentInFlight } from "@gebook/shared/domain/payment-shared";
import { effectivePaymentStatus } from "@gebook/shared/domain/payment-totals";
import { formatDateTime, formatPrice } from "@gebook/shared/utils/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Détail d’un paiement",
  robots: { index: false, follow: false },
};

/**
 * « Paiement — détail » du document validé.
 *
 * La route porte le numéro de commande en plus de l'identifiant de la
 * tentative, parce que l'API n'offre aucune lecture d'un paiement isolé : seule
 * `GET /orders/:orderNumber/payments` existe, et c'est elle qui vérifie que la
 * commande appartient bien au lecteur. L'identifiant seul dans l'URL
 * n'autoriserait rien de plus — il ne sert qu'à choisir la tentative dans la
 * réponse.
 *
 * Trois champs du document sont absents, et le resteront tant que l'API ne les
 * portera pas : le moyen de paiement (tâche B4), le numéro de téléphone du
 * payeur et l'identifiant de transaction du prestataire — ce dernier est
 * **volontairement** écarté de `PaymentResponse`. Le reçu téléchargeable, que le
 * document lui-même marque « à confirmer », n'existe pas davantage.
 */
export default async function PaymentDetailPage(
  props: PageProps<"/mes-paiements/[orderNumber]/[paymentId]">,
) {
  const { orderNumber, paymentId } = await props.params;
  const user = await requireUser(`/mes-paiements/${orderNumber}/${paymentId}`);

  const [order, payments] = await Promise.all([
    loadOrder(orderNumber),
    loadPayments(orderNumber),
  ]);

  const payment = payments.find((candidate) => candidate.id === paymentId);
  if (!payment) notFound();

  /*
   * Même lecture croisée que le détail de commande : une tentative restée en
   * vol sur une commande qui n'attend plus de règlement est abandonnée, et ne
   * doit ni s'annoncer en attente ni proposer une vérification.
   */
  const status = effectivePaymentStatus(payment, order.status);
  const stillInFlight = isPaymentInFlight(payment) && status === payment.status;
  const steps = paymentTimeline({ ...payment, status });
  const amount = payment.paidAmount ?? payment.expectedAmount;

  return (
    <AccountShell
      user={user}
      back={{ href: "/mes-paiements", label: "Mes paiements" }}
      title={`Paiement de ${formatPrice(amount)}`}
      description={orderItemsLabel(order.items)}
      actions={<PaymentStatusBadge status={status} />}
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:gap-10">
        <Panel title="Transaction" className="min-w-0">
          <dl className="divide-border divide-y divide-dashed text-sm">
            <Row label="Référence de la tentative">
              <span className="font-mono text-[0.8125rem] break-all">{payment.id}</span>
            </Row>
            <Row label="Date">
              <span className="tnum">{formatDateTime(payment.createdAt)}</span>
            </Row>
            {payment.paidAt && (
              <Row label="Validée le">
                <span className="tnum">{formatDateTime(payment.paidAt)}</span>
              </Row>
            )}
            <Row label="Commande liée">
              <Link
                href={`/mes-commandes/${order.orderNumber}`}
                className="text-primary tnum font-semibold hover:underline"
              >
                {order.orderNumber}
              </Link>
            </Row>
            <Row label="Montant attendu">
              <span className="tnum">{formatPrice(payment.expectedAmount)}</span>
            </Row>
            <Row label="Montant débité">
              <span className="tnum">
                {payment.paidAmount === null ? (
                  <span className="text-muted-foreground font-normal">
                    Aucun montant débité
                  </span>
                ) : (
                  formatPrice(payment.paidAmount)
                )}
              </span>
            </Row>
          </dl>
        </Panel>

        <div className="min-w-0 space-y-6">
          <Panel title="Historique">
            <OrderTimeline steps={steps} />
          </Panel>

          <div className="grid gap-3">
            {stillInFlight && (
              <VerifyPaymentButton
                orderNumber={order.orderNumber}
                paymentId={payment.id}
              />
            )}
            <Button asChild variant="outline">
              <Link href={`/mes-commandes/${order.orderNumber}`}>Voir la commande</Link>
            </Button>
          </div>
        </div>
      </div>
    </AccountShell>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-3 first:pt-0 last:pb-0">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="text-secondary min-w-0 text-right font-medium">{children}</dd>
    </div>
  );
}

async function loadOrder(orderNumber: string) {
  try {
    return await fetchOrder(orderNumber);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) notFound();
    throw error;
  }
}

async function loadPayments(orderNumber: string) {
  try {
    return await fetchOrderPayments(orderNumber);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) notFound();
    throw error;
  }
}

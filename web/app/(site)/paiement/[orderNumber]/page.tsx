import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MapPin } from "lucide-react";

import { Container } from "@/src/components/layout/page-shell";
import { CheckoutSteps } from "@/src/components/checkout/checkout-steps";
import { PaymentFlow } from "@/src/components/checkout/payment-flow";
import { orderItemsLabel } from "@/src/components/checkout/order-items-label";
import { ApiError } from "@/src/lib/server/api";
import { requireUser } from "@/src/lib/server/auth";
import { formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";
import { paymentStage } from "@gebook/shared/domain/checkout-state";
import { DataRow, DataTable } from "@gebook/shared/ui/data-table";
import { fetchOrder, type Order } from "@/src/lib/server/orders";
import { fetchOrderPayments, fetchPaymentChannels } from "@/src/lib/server/payments";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paiement",
  robots: { index: false, follow: false },
};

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

/**
 * Étape 3 du tunnel d'achat — le règlement.
 *
 * La page ne décide rien : elle lit l'état réel de la commande et de ses
 * tentatives de paiement, et `PaymentFlow` en déduit l'écran. Un retour de
 * navigation depuis un prestataire n'est jamais une preuve de paiement ; seul
 * le statut de la commande, que la notification signée fait basculer, l'est.
 */
export default async function PaymentPage(props: PageProps<"/paiement/[orderNumber]">) {
  const { orderNumber } = await props.params;
  await requireUser(`/paiement/${orderNumber}`);

  const order = await loadOrder(orderNumber);
  // Les deux appels sont indépendants : les enchaîner ferait attendre la page
  // pour rien.
  const [payments, channels] = await Promise.all([
    fetchOrderPayments(order.orderNumber),
    fetchPaymentChannels(),
  ]);

  const stage = paymentStage(order.status, payments);
  // Le détail des articles n'a sa place que tant qu'un règlement est encore
  // possible : sur un écran d'attente ou de confirmation, le document validé ne
  // montre que le rappel en trois lignes, et tout le reste détourne du geste
  // attendu.
  const showDetails =
    stage === "choose_method" || stage === "failed" || stage === "cancelled";

  return (
    <Container size="wide" className="pb-20">
      <CheckoutSteps
        current={stage === "succeeded" ? "Confirmation" : "Paiement"}
        className="mt-6"
      />

      <PaymentFlow
        orderNumber={order.orderNumber}
        orderStatus={order.status}
        totalAmount={order.totalAmount}
        itemsLabel={orderItemsLabel(order.items)}
        payments={payments}
        channels={channels}
      />

      {showDetails && (
        <div className="border-border mx-auto max-w-3xl space-y-10 border-t pt-10 lg:mx-0 lg:max-w-none">
          <OrderItemsTable order={order} />
          {order.recipientName && <DeliveryDetails order={order} />}
        </div>
      )}
    </Container>
  );
}

function OrderItemsTable({ order }: { order: Order }) {
  return (
    <section>
      <h2 className="type-panel text-secondary mb-4">Articles commandés</h2>
      <DataTable
        caption={`Articles de la commande ${order.orderNumber}`}
        head={
          <>
            <th scope="col">Œuvre</th>
            <th scope="col">Format</th>
            <th scope="col" className="text-right!">
              Prix
            </th>
            <th scope="col" className="text-right!">
              Qté
            </th>
            <th scope="col" className="text-right!">
              Total
            </th>
          </>
        }
      >
        {order.items.map((item) => (
          <DataRow key={item.id}>
            <td>
              <p className="text-secondary font-medium">{item.workTitle}</p>
              <p className="type-secondary">{item.authorName}</p>
            </td>
            <td className="text-muted-foreground">{formatTypeLabel(item.formatType)}</td>
            <td className="text-muted-foreground tnum text-right">
              {formatPrice(item.unitPrice)}
            </td>
            <td className="text-muted-foreground tnum text-right">{item.quantity}</td>
            <td className="text-secondary tnum text-right font-semibold">
              {formatPrice(item.lineTotal)}
            </td>
          </DataRow>
        ))}
      </DataTable>

      <div className="mt-5 flex justify-end">
        <dl className="w-full max-w-xs space-y-2 text-sm">
          <Line label="Sous-total" value={formatPrice(order.subtotal)} />
          {/*
           * Frais et remise n'apparaissent que lorsqu'ils existent réellement.
           * Une ligne « Frais : 0 FCFA » affichée d'office laisserait croire
           * qu'un barème existe — le document marque cette règle « à
           * confirmer », et le calcul de commande n'en applique aucun.
           */}
          {Number(order.deliveryFee) > 0 && (
            <Line label="Livraison" value={formatPrice(order.deliveryFee)} />
          )}
          {Number(order.discountAmount) > 0 && (
            <Line label="Remise" value={`−${formatPrice(order.discountAmount)}`} />
          )}
          <div className="border-border flex items-baseline justify-between border-t pt-2.5">
            <dt className="text-secondary font-semibold">Total</dt>
            <dd className="text-secondary tnum text-lg font-semibold">
              {formatPrice(order.totalAmount)}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function DeliveryDetails({ order }: { order: Order }) {
  return (
    <section>
      <h2 className="type-panel text-secondary mb-4">Remise de la commande</h2>
      <div className="border-border bg-card rounded-card flex items-start gap-3.5 border p-5">
        <MapPin aria-hidden className="text-primary mt-0.5 size-5 shrink-0" />
        <address className="space-y-1 text-sm not-italic">
          <p className="text-secondary font-medium">{order.recipientName}</p>
          {order.deliveryPhone && (
            <p className="text-muted-foreground">{order.deliveryPhone}</p>
          )}
          {(order.deliveryAddress ?? order.deliveryCity ?? order.deliveryCountry) && (
            <p className="text-muted-foreground">
              {[
                order.deliveryAddress,
                order.deliveryDistrict,
                order.deliveryCity,
                order.deliveryCountry,
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
          )}
          {order.deliveryLandmark && (
            <p className="type-secondary">Repère : {order.deliveryLandmark}</p>
          )}
        </address>
      </div>
    </section>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-muted-foreground flex items-baseline justify-between">
      <dt>{label}</dt>
      <dd className="tnum">{value}</dd>
    </div>
  );
}

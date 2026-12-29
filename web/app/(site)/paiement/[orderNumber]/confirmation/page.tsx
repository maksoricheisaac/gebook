import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";
import { Container } from "@/src/components/layout/page-shell";
import { CheckoutSteps } from "@/src/components/checkout/checkout-steps";
import { orderItemsLabel } from "@/src/components/checkout/order-items-label";
import { ApiError } from "@/src/lib/server/api";
import { requireUser } from "@/src/lib/server/auth";
import { fetchMyLibrary } from "@/src/lib/server/library";
import { fetchOrder, type Order } from "@/src/lib/server/orders";
import { fetchOrderPayments } from "@/src/lib/server/payments";
import { paymentStage } from "@gebook/shared/domain/checkout-state";
import { formatDateTime, formatPrice } from "@gebook/shared/utils/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Commande confirmée",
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
 * Étape 4 du tunnel d'achat — confirmation de commande.
 *
 * Cette page est la seule à dire « Commande confirmée », et elle ne peut pas
 * être atteinte autrement : si la commande n'est pas réglée côté serveur, elle
 * renvoie à l'écran de paiement. Sans ce garde-fou, l'URL se devinerait et
 * afficherait une confirmation sur une commande impayée — exactement la page
 * « qui affiche une réussite alors que l'opération a échoué » que la mission
 * interdit.
 *
 * L'accès à la bibliothèque n'est pas davantage supposé : il est **vérifié**.
 * Un format numérique n'entre dans `reader_library` que par le webhook du
 * prestataire, et c'est `GET /library` qui dit s'il y est. Tant qu'il n'y est
 * pas, la page le dit au lieu d'inviter à ouvrir une étagère vide.
 */
export default async function OrderConfirmationPage(
  props: PageProps<"/paiement/[orderNumber]/confirmation">,
) {
  const { orderNumber } = await props.params;
  const user = await requireUser(`/paiement/${orderNumber}/confirmation`);

  const order = await loadOrder(orderNumber);
  const payments = await fetchOrderPayments(order.orderNumber);

  if (paymentStage(order.status, payments) !== "succeeded") {
    redirect(`/paiement/${order.orderNumber}`);
  }

  const settled = payments.find((payment) => payment.status === "successful");

  /*
   * Les articles de cette commande réellement présents dans la bibliothèque.
   * Une panne de lecture ne doit pas faire échouer la confirmation d'un
   * paiement qui, lui, a bien eu lieu : la page se contente alors de ne rien
   * affirmer sur la bibliothèque.
   */
  const granted = await fetchGrantedKeys();
  const inLibrary =
    granted === null
      ? null
      : order.items.filter((item) =>
          granted.has(libraryKey(item.workTitle, item.formatType)),
        );

  return (
    <Container size="wide" className="pb-20">
      <CheckoutSteps current="Confirmation" className="mt-6" />

      <div className="mx-auto w-full max-w-2xl py-14">
        <p className="type-label bg-success-muted text-success-foreground inline-flex items-center gap-2 rounded-full px-3 py-1">
          Commande confirmée
        </p>

        <CheckCircle2 aria-hidden className="text-success mt-8 size-10" />

        <h1 className="type-h1 text-secondary mt-6 text-balance">
          Bonne lecture, {user.firstName}
        </h1>

        <p className="text-muted-foreground mt-4 text-[0.9375rem] leading-relaxed text-pretty">
          {inLibrary && inLibrary.length > 0
            ? `${joinTitles(inLibrary.map((item) => item.workTitle))} ${
                inLibrary.length > 1 ? "sont" : "est"
              } dans votre bibliothèque. `
            : ""}
          Un reçu part à l’adresse {user.email}.
        </p>

        {/*
         * Un format imprimé n'entre jamais dans la bibliothèque : il est
         * préparé puis remis. Le dire ici évite d'attendre un téléchargement
         * qui ne viendra pas.
         */}
        {inLibrary !== null && inLibrary.length < order.items.length && (
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed text-pretty">
            {inLibrary.length === 0
              ? "Vos accès sont en cours d’ouverture ; les formats imprimés, eux, sont préparés par le vendeur puis remis."
              : "Les autres articles de cette commande sont préparés par le vendeur puis remis."}
          </p>
        )}

        <dl className="border-border mt-10 divide-y divide-dashed border-y text-sm">
          <Row label="Référence" value={order.orderNumber} mono />
          <Row label="Livre" value={orderItemsLabel(order.items)} />
          <Row
            label="Montant payé"
            value={formatPrice(settled?.paidAmount ?? order.totalAmount)}
            mono
          />
          {/*
           * Le document validé ajoute ici « Moyen de paiement ». L'opérateur
           * choisi n'est conservé nulle part côté API : la ligne est absente
           * plutôt qu'inventée (voir REFONTE_DESIGN_VALIDE.md).
           */}
          {order.paidAt && <Row label="Date" value={formatDateTime(order.paidAt)} mono />}
        </dl>

        <div className="mt-10 flex flex-wrap gap-3">
          {inLibrary && inLibrary.length > 0 && (
            <Button asChild size="lg">
              <Link href="/bibliotheque">Ouvrir ma bibliothèque</Link>
            </Button>
          )}
          <Button
            asChild
            size="lg"
            variant={inLibrary && inLibrary.length > 0 ? "outline" : "default"}
          >
            <Link href="/mes-commandes">Voir la commande</Link>
          </Button>
        </div>
      </div>
    </Container>
  );
}

/**
 * Ce que la bibliothèque du lecteur contient réellement, ou `null` si elle n'a
 * pas pu être lue.
 *
 * Le rapprochement se fait sur le titre et le format, faute de mieux :
 * `GET /library` n'expose ni `workFormatId` ni la ligne de commande d'origine
 * (`LibraryEntryResponse`). C'est une limite documentée, pas une approximation
 * de confort — et elle ne porte que sur l'énumération des titres, jamais sur le
 * fait qu'un paiement a eu lieu.
 *
 * L'invariant qui compte, lui, est tenu côté serveur : `readerLibrary` est
 * alimentée dans la **même transaction** que le passage de la commande à
 * `paid` (`payment-webhook.service.ts`). Une commande réglée a donc bien ses
 * accès numériques ouverts ; cette lecture sert seulement à savoir lesquels.
 */
async function fetchGrantedKeys(): Promise<Set<string> | null> {
  try {
    const library = await fetchMyLibrary();
    return new Set(
      library.data
        .filter((entry) => entry.accessStatus === "active")
        .map((entry) => libraryKey(entry.workTitle, entry.formatType)),
    );
  } catch {
    return null;
  }
}

function libraryKey(workTitle: string, formatType: string): string {
  return `${workTitle}\u0000${formatType}`;
}

/** « A, B et C » — l'énumération française, pas une liste à virgules. */
function joinTitles(titles: string[]): string {
  const last = titles.at(-1);
  if (titles.length <= 1 || last === undefined) return titles[0] ?? "";
  return `${titles.slice(0, -1).join(", ")} et ${last}`;
}

function Row({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-3.5">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd
        className={`text-secondary text-right font-medium text-pretty${mono ? " tnum" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

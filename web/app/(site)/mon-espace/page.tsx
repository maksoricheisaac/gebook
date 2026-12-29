import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Download, Loader2, Rocket } from "lucide-react";

import { AccountShell } from "@/src/components/account/account-shell";
import { BookCover } from "@/src/components/catalog/book-cover";
import { InvitationAcceptCard } from "@/src/components/account/invitation-accept-card";
import { OrderStatusBadge } from "@/src/components/orders/order-status-badge";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { Panel } from "@gebook/shared/ui/panel";
import { isPayable } from "@gebook/shared/domain/order-transitions";
import { isPaymentInFlight } from "@gebook/shared/domain/payment-shared";
import { requireRole } from "@/src/lib/server/auth";
import { adminUrl } from "@/src/lib/shared/admin-url";
import { formatDate, formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";
import { canDownload, fetchMyLibrary, type LibraryEntry } from "@/src/lib/server/library";
import { fetchMyOrders, type Order } from "@/src/lib/server/orders";
import { fetchOrderPayments } from "@/src/lib/server/payments";
import { getTenantMemberships } from "@/src/lib/server/tenant";
import { orderItemsLabel } from "@/src/components/checkout/order-items-label";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mon espace",
  robots: { index: false, follow: false },
};

/**
 * « Vue d'ensemble » du document validé.
 *
 * Elle répond à trois questions dans cet ordre : y a-t-il quelque chose à faire
 * maintenant, qu'est-ce que je viens d'acquérir, où en sont mes commandes.
 *
 * Deux blocs du document ne sont pas construits, faute de route : le flux
 * « Activité » — aucun journal n'est lisible côté lecteur, `activity_logs` est
 * réservé à l'administration — et le bouton « Suivre » un auteur, qui suppose
 * une relation d'abonnement que le modèle ne porte pas. Voir
 * `docs/REFONTE_DESIGN_VALIDE.md` §4.
 */
export default async function ReaderSpacePage() {
  const user = await requireRole(["reader", "admin"], "/mon-espace");
  const [orders, library, memberships] = await Promise.all([
    fetchMyOrders(1),
    fetchMyLibrary(1),
    getTenantMemberships(),
  ]);

  const recent = orders.data.slice(0, 4);
  const toSettle = orders.data.filter((order) => isPayable(order.status));
  const readable = library.data.filter(canDownload);
  const lastBook = readable[0];
  const alsoAcquired = readable.slice(1, 5);

  /*
   * La commande dont une tentative attend encore l'opérateur. Les tentatives ne
   * sont lues que pour les commandes en attente de paiement — au plus quelques
   * requêtes, là où parcourir toutes les commandes en coûterait autant qu'il y
   * en a.
   */
  const verifying = await findVerifyingOrder(
    orders.data.filter((order) => order.status === "awaiting_payment"),
  );

  // Voir le commentaire équivalent dans `account-shell.tsx` : un platform_admin
  // n'est jamais membre d'un tenant, mais accède à `/admin` tout de même.
  const hasTenantAccess =
    memberships.some((m) => m.status === "active") || user.roles.includes("admin");
  const pendingInvitations = memberships.filter((m) => m.status === "invited");

  return (
    <AccountShell
      user={user}
      title={`Bonjour ${user.firstName}`}
      description="Voici où en sont vos achats et ce que vous pouvez lire."
    >
      <div className="space-y-10">
        {verifying && (
          <section
            role="status"
            className="border-warning/40 bg-warning-muted/50 rounded-panel flex gap-4 border p-5"
          >
            <Loader2
              aria-hidden
              className="text-warning-foreground mt-0.5 size-5 shrink-0 animate-spin"
            />
            <div className="min-w-0 flex-1">
              <h2 className="text-secondary font-semibold">
                Un paiement est en cours de vérification
              </h2>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed text-pretty">
                {orderItemsLabel(verifying.items)}, {formatPrice(verifying.totalAmount)}.
                Le livre sera ajouté dès la confirmation de l’opérateur.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link href={`/mes-commandes/${verifying.orderNumber}`}>
                  Suivre la commande
                </Link>
              </Button>
            </div>
          </section>
        )}

        {pendingInvitations.length > 0 && (
          <section className="border-accent/40 bg-accent-muted/50 rounded-panel border p-5">
            <h2 className="type-h3 text-secondary">
              {pendingInvitations.length > 1
                ? `${pendingInvitations.length} invitations à rejoindre une équipe`
                : "Une invitation à rejoindre une équipe"}
            </h2>
            <p className="text-muted-foreground mt-1.5 text-sm">
              Acceptez pour accéder à l’espace éditeur avec le rôle proposé.
            </p>
            <ul className="mt-4 space-y-3">
              {pendingInvitations.map((membership) => (
                <InvitationAcceptCard key={membership.tenantId} membership={membership} />
              ))}
            </ul>
          </section>
        )}

        {toSettle.length > 0 && (
          <section className="border-accent/40 bg-accent-muted/50 rounded-panel border p-5">
            <h2 className="type-h3 text-secondary">
              {toSettle.length > 1
                ? `${toSettle.length} commandes attendent leur règlement`
                : "Une commande attend son règlement"}
            </h2>
            <p className="text-muted-foreground mt-1.5 text-sm">
              Vos exemplaires sont réservés. Le règlement se fait depuis la page de la
              commande.
            </p>
            <Button asChild className="mt-4">
              <Link href={`/paiement/${toSettle[0]!.orderNumber}`}>
                Régler la commande {toSettle[0]!.orderNumber}
              </Link>
            </Button>
          </section>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,17rem)] lg:gap-10">
          <div className="min-w-0 space-y-10">
            {lastBook ? (
              <section>
                <h2 className="type-h3 text-secondary mb-4">Votre dernier livre</h2>
                <LastBook entry={lastBook} />
              </section>
            ) : (
              <section className="border-border-strong bg-card rounded-panel border border-dashed p-8 text-center">
                <h2 className="type-h3 text-secondary">
                  Votre bibliothèque est encore vide
                </h2>
                <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm text-pretty">
                  Les livres numériques que vous achetez s’y ajoutent dès la confirmation
                  du paiement.
                </p>
                <Button asChild className="mt-5">
                  <Link href="/livres">Découvrir le catalogue</Link>
                </Button>
              </section>
            )}

            {alsoAcquired.length > 0 && (
              <section>
                <h2 className="type-h3 text-secondary mb-4">Acquis récemment</h2>
                <ul className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-4">
                  {alsoAcquired.map((entry) => (
                    <li key={entry.id}>
                      <Link href={`/livres/${entry.workSlug}`} className="group block">
                        <BookCover
                          title={entry.workTitle}
                          authorName={entry.authorName}
                          coverPath={entry.coverPath}
                          sizes="(min-width: 640px) 160px, 45vw"
                        />
                        <p className="text-secondary mt-2 text-sm leading-snug font-semibold group-hover:underline">
                          {entry.workTitle}
                        </p>
                        <p className="type-caption">{entry.authorName}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <div className="mb-4 flex items-end justify-between gap-4">
                <h2 className="type-h3 text-secondary">Commandes récentes</h2>
                {orders.data.length > 0 && (
                  <Link
                    href="/mes-commandes"
                    className="text-primary inline-flex items-center gap-1 text-sm font-semibold hover:underline"
                  >
                    Tout voir
                    <ArrowRight aria-hidden className="size-4" />
                  </Link>
                )}
              </div>

              {recent.length === 0 ? (
                <p className="text-muted-foreground text-sm text-pretty">
                  Vos achats apparaîtront ici avec leur numéro et leur statut.
                </p>
              ) : (
                <ul className="divide-border border-border rounded-panel divide-y border">
                  {recent.map((order) => (
                    <li key={order.id}>
                      <Link
                        href={`/mes-commandes/${order.orderNumber}`}
                        className="hover:bg-paper-100/70 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors duration-[--duration-fast]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="text-secondary block text-sm leading-snug font-semibold">
                            {orderItemsLabel(order.items)}
                          </span>
                          <span className="type-meta">
                            <span className="tnum">{order.orderNumber}</span>,{" "}
                            {formatDate(order.createdAt)}
                          </span>
                        </span>
                        <OrderStatusBadge status={order.status} />
                        <span className="text-secondary tnum w-24 text-right text-sm font-semibold">
                          {formatPrice(order.totalAmount)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside className="min-w-0 space-y-6">
            <Panel title="Dans votre bibliothèque">
              <p className="font-heading text-secondary tnum text-4xl font-semibold">
                {library.meta.total}
              </p>
              <p className="type-caption">
                {library.meta.total === 0
                  ? "aucun livre pour l’instant"
                  : `${readable.length} ${readable.length > 1 ? "livres disponibles" : "livre disponible"}`}
              </p>
              <div className="mt-4 grid gap-2">
                <Button asChild size="sm">
                  <Link href="/bibliotheque">Ouvrir ma bibliothèque</Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link href="/mes-paiements">Voir mes paiements</Link>
                </Button>
              </div>
            </Panel>

            <Panel
              title={hasTenantAccess ? "Votre espace éditeur" : "Publier sur GeBook"}
            >
              <span
                aria-hidden
                className="bg-secondary text-secondary-foreground mb-3 grid size-10 place-items-center rounded-full"
              >
                <Rocket aria-hidden className="size-4" />
              </span>
              <p className="text-muted-foreground text-sm leading-relaxed text-pretty">
                {hasTenantAccess
                  ? "Retrouvez vos œuvres, vos ventes et votre équipe depuis l’administration de votre espace."
                  : "Ouvrez votre espace pour publier vos œuvres, suivre vos ventes et inviter une équipe."}
              </p>
              <Button asChild size="sm" variant="outline" className="mt-4">
                <Link href={hasTenantAccess ? adminUrl() : "/creer-un-espace"}>
                  {hasTenantAccess ? "Accéder à mon espace" : "Créer mon espace"}
                </Link>
              </Button>
            </Panel>
          </aside>
        </div>
      </div>
    </AccountShell>
  );
}

/** « Votre dernier livre » : la vignette mise en avant du document validé. */
function LastBook({ entry }: { entry: LibraryEntry }) {
  return (
    <article className="border-border bg-card rounded-panel flex gap-5 border p-5">
      <Link href={`/livres/${entry.workSlug}`} className="w-24 shrink-0 sm:w-28">
        <BookCover
          title={entry.workTitle}
          authorName={entry.authorName}
          coverPath={entry.coverPath}
          sizes="112px"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
        <div className="min-w-0">
          <h3 className="type-h3 text-secondary leading-snug">
            <Link href={`/livres/${entry.workSlug}`} className="hover:underline">
              {entry.workTitle}
            </Link>
          </h3>
          <p className="type-caption mt-1">
            {entry.authorName} · {formatTypeLabel(entry.formatType)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button asChild size="sm">
            {/* Flux de fichier : lien direct, jamais une navigation de page. */}
            <a href={`/api/library/${entry.id}/download`} download>
              <Download aria-hidden />
              Télécharger
              <span className="sr-only"> — {entry.workTitle}</span>
            </a>
          </Button>
          <Badge variant="tag">{formatTypeLabel(entry.formatType)}</Badge>
        </div>
      </div>
    </article>
  );
}

/**
 * La première commande dont une tentative attend encore l'opérateur.
 *
 * Une tentative en vol est la seule chose qui justifie le bandeau : une commande
 * `awaiting_payment` sans tentative n'attend personne, elle attend que le
 * lecteur paie — ce que dit déjà le bloc « commande à régler ».
 */
async function findVerifyingOrder(candidates: Order[]): Promise<Order | null> {
  const checked = await Promise.all(
    candidates.map(async (order) => {
      const payments = await fetchOrderPayments(order.orderNumber).catch(() => []);
      return payments.some(isPaymentInFlight) ? order : null;
    }),
  );

  return checked.find((order): order is Order => order !== null) ?? null;
}

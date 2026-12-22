"use client";

import { useActionState, useRef, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FlaskConical,
  Info,
  XCircle,
} from "lucide-react";

import { Button } from "@/src/components/ui/button";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { Field, FormError } from "@/src/components/ui/field";
import { Input, Select } from "@/src/components/ui/input";
import { formatDateTime, formatPrice } from "@gebook/shared/utils/format";
import {
  cancelOrderAction,
  type CancelOrderFormState,
} from "@/src/lib/actions/order-actions";
import {
  simulatePaymentAction,
  startPaymentAction,
  type PaymentFormState,
} from "@/src/lib/actions/payment-actions";
import {
  isPaymentInFlight,
  paymentStatusLabel,
  SIMULATION_PROVIDER_CODE,
  type Payment,
  type PaymentChannel,
} from "@gebook/shared/domain/payment-shared";

const initialState: PaymentFormState = {};
const initialCancelState: CancelOrderFormState = {};

interface ChannelGroup {
  country: string;
  label: string;
  channels: PaymentChannel[];
}

/**
 * Regroupe les opérateurs par pays, dans l'ordre où l'API les renvoie.
 *
 * Le prestataire couvre plusieurs pays d'Afrique et un même compte marchand
 * peut en servir plusieurs : une liste à plat mêlerait « MTN » congolais et
 * « MTN » béninois sans rien pour les distinguer.
 */
function groupByCountry(channels: PaymentChannel[]): ChannelGroup[] {
  const groups: ChannelGroup[] = [];
  for (const channel of channels) {
    const existing = groups.find((group) => group.country === channel.country);
    if (existing) {
      existing.channels.push(channel);
      continue;
    }
    groups.push({
      country: channel.country,
      label: channel.countryName || channel.country,
      channels: [channel],
    });
  }
  return groups;
}

/** Statuts de commande depuis lesquels une tentative de paiement est recevable. */
const PAYABLE_ORDER_STATUSES = ["pending", "awaiting_payment", "failed"];

/**
 * Règlement d'une commande.
 *
 * Le composant n'annonce JAMAIS un paiement qui n'a pas eu lieu. « Payée » ne
 * s'affiche que lorsque l'API a confirmé le règlement, à la suite d'une
 * notification signée du prestataire.
 *
 * Le règlement passe par SasPay : le lecteur choisit son opérateur Mobile
 * Money, saisit le numéro à débiter, et reçoit une demande de confirmation sur
 * son téléphone. Le bouton porte le montant, parce qu'un « Payer » seul laisse
 * le doute sur ce qui va être débité au moment où ce doute coûte le plus cher.
 *
 * Rien ici ne conclut qu'un paiement a réussi : ni le retour du formulaire, ni
 * une redirection. Seul le statut de la commande, confirmé par l'API après une
 * notification signée du prestataire, fait basculer l'écran en « Paiement
 * confirmé ».
 *
 * Le bloc de simulation reste visuellement traité comme ce qu'il est — un outil
 * de développement, hachuré et à part — pour ne jamais être confondu avec un
 * moyen de paiement réel.
 */
export function PaymentPanel({
  orderNumber,
  orderStatus,
  totalAmount,
  paidAt,
  payments,
  channels,
}: {
  orderNumber: string;
  orderStatus: string;
  totalAmount: string;
  paidAt: string | null;
  payments: Payment[];
  /** Opérateurs proposés par le prestataire. Vide : aucun choix à faire. */
  channels: PaymentChannel[];
}) {
  const [startState, startAction, startPending] = useActionState(
    startPaymentAction,
    initialState,
  );
  const [simulateState, simulateAction, simulatePending] = useActionState(
    simulatePaymentAction,
    initialState,
  );
  const [cancelState, cancelAction, cancelPending] = useActionState(
    cancelOrderAction,
    initialCancelState,
  );
  // L'opérateur choisi commande deux choses : le pays envoyé au prestataire
  // (déduit du réseau, jamais saisi) et la présence du code de confirmation.
  const [channelCode, setChannelCode] = useState("");
  const activeChannel = channels.find((channel) => channel.code === channelCode);
  const countryGroups = groupByCountry(channels);

  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const cancelFormRef = useRef<HTMLFormElement>(null);

  const inFlight = payments.find(isPaymentInFlight);
  const lastAttempt = payments[0];

  if (orderStatus === "paid") {
    return (
      <section className="border-success/30 bg-success-muted rounded-lg border p-6">
        <div className="flex items-start gap-3.5">
          <CheckCircle2 aria-hidden className="text-success mt-0.5 size-6 shrink-0" />
          <div>
            <h2 className="type-h3 text-secondary">Paiement confirmé</h2>
            <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
              {formatPrice(totalAmount)} réglés
              {paidAt ? ` le ${formatDateTime(paidAt)}` : ""}. Vos formats numériques
              seront ajoutés à votre bibliothèque dès son ouverture.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (!PAYABLE_ORDER_STATUSES.includes(orderStatus)) {
    return (
      <section className="border-border bg-card rounded-lg border p-6">
        <div className="text-muted-foreground flex items-start gap-3.5 text-sm">
          <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p>
            Cette commande n’attend plus de paiement. Son statut actuel est indiqué en
            haut de page.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="border-border bg-card overflow-hidden rounded-lg border">
      <div className="border-border border-b p-6">
        <h2 className="type-h3 text-secondary">Régler la commande</h2>
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
          <span className="text-muted-foreground text-sm">Montant à payer</span>
          <span className="font-heading text-secondary tnum text-2xl font-semibold">
            {formatPrice(totalAmount)}
          </span>
        </div>
        {lastAttempt && (
          <p className="type-caption mt-2">
            Dernière tentative : {paymentStatusLabel(lastAttempt.status)}.
          </p>
        )}
      </div>

      <div className="p-6">
        {!inFlight && (
          <form action={startAction} className="space-y-4">
            <input type="hidden" name="orderNumber" value={orderNumber} />

            {channels.length > 0 && (
              <Field
                id="providerChannel"
                label="Opérateur Mobile Money"
                hint={
                  countryGroups.length > 1
                    ? "Les opérateurs sont regroupés par pays."
                    : undefined
                }
                required
                error={startState.fieldErrors?.providerChannel}
              >
                <Select
                  name="providerChannel"
                  value={channelCode}
                  onChange={(event) => setChannelCode(event.target.value)}
                >
                  <option value="" disabled>
                    Choisissez votre opérateur
                  </option>
                  {/*
                   * Le prestataire dessert plusieurs pays d'Afrique : un même
                   * compte marchand peut encaisser au Congo, au Bénin ou au
                   * Sénégal. Les opérateurs sont donc groupés par pays, et le
                   * pays du paiement se déduit de l'opérateur choisi — il n'est
                   * jamais demandé au lecteur, qui le connaît déjà.
                   */}
                  {countryGroups.map((group) => (
                    <optgroup key={group.country} label={group.label}>
                      {group.channels.map((channel) => (
                        <option key={channel.code} value={channel.code}>
                          {channel.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              </Field>
            )}

            <Field
              id="customerPhone"
              label="Numéro à débiter"
              hint="Au format international, ex. +242 06 660 00 00. C’est ce numéro qui recevra la demande de paiement."
              required={channels.length > 0}
              error={startState.fieldErrors?.customerPhone}
            >
              <Input
                type="tel"
                name="customerPhone"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+242 06 660 00 00"
              />
            </Field>

            {/*
             * Certains réseaux (Wave, Orange Money…) exigent un code que le
             * lecteur génère lui-même sur son téléphone AVANT de payer. Le
             * champ n'apparaît que pour ces réseaux-là, avec la marche à suivre
             * telle que le prestataire la rédige : demander ce code à tout le
             * monde ferait échouer les autres.
             */}
            {activeChannel?.otpRequired && (
              <Field
                id="otp"
                label="Code de confirmation"
                hint={
                  activeChannel.otpInstructions ||
                  "Votre opérateur exige un code à générer sur votre téléphone avant de payer."
                }
                required
                error={startState.fieldErrors?.otp}
              >
                <Input
                  name="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={20}
                />
              </Field>
            )}

            {/*
             * Le libellé dit le montant. Un bouton « Payer » seul laisse le
             * doute sur ce qui va être débité, au moment précis où ce doute
             * coûte le plus cher.
             */}
            <Button type="submit" size="lg" isLoading={startPending}>
              {!startPending && <CreditCard aria-hidden />}
              {startPending
                ? "Envoi de la demande…"
                : `Payer ${formatPrice(totalAmount)}`}
            </Button>

            <p className="type-caption">
              Vous recevrez une demande de confirmation sur votre téléphone. Votre
              commande ne sera réglée qu’une fois cette demande validée.
            </p>

            <FormError
              message={
                startState.error ??
                startState.fieldErrors?._form ??
                startState.fieldErrors?.orderNumber
              }
            />
          </form>
        )}

        {inFlight && (
          <div className="border-border bg-paper-100 rounded-md border p-4">
            <p className="text-secondary text-sm font-semibold">
              Demande de paiement en cours
            </p>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed text-pretty">
              {inFlight.checkoutUrl
                ? "Terminez le paiement chez le prestataire, puis revenez sur cette page."
                : "Validez la demande reçue sur votre téléphone. Cette page se mettra à jour une fois le paiement confirmé."}
            </p>
          </div>
        )}

        {/*
         * `checkoutUrl` est vide sur un push direct (MTN Bénin…) mais NON vide
         * sur Wave, Orange Money, Djamo ou carte : sans cette redirection,
         * aucun paiement n'a lieu sur ces canaux.
         */}
        {inFlight?.checkoutUrl && (
          <a
            href={inFlight.checkoutUrl}
            className="text-primary mt-4 inline-flex items-center gap-2 text-sm font-semibold hover:underline"
          >
            <ExternalLink aria-hidden className="size-4" />
            Reprendre le paiement chez le prestataire
          </a>
        )}

        {inFlight?.providerCode === SIMULATION_PROVIDER_CODE && (
          <div className="border-warning/40 bg-warning-muted/50 mt-5 rounded-md border p-4">
            <p className="text-secondary flex items-start gap-2 text-sm font-semibold">
              <FlaskConical aria-hidden className="text-warning mt-0.5 size-4 shrink-0" />
              Prestataire de simulation — environnement de développement
            </p>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed text-pretty">
              Les boutons ci-dessous demandent au prestataire de simulation d’émettre une
              notification, exactement comme le ferait un vrai prestataire. Aucun montant
              n’est débité.
            </p>

            <form action={simulateAction} className="mt-4 flex flex-wrap gap-3">
              <input type="hidden" name="paymentId" value={inFlight.id} />
              <input type="hidden" name="orderNumber" value={orderNumber} />
              <Button
                type="submit"
                name="outcome"
                value="successful"
                variant="secondary"
                size="sm"
                disabled={simulatePending}
              >
                Simuler un règlement réussi
              </Button>
              <Button
                type="submit"
                name="outcome"
                value="failed"
                variant="outline"
                size="sm"
                disabled={simulatePending}
              >
                Simuler un échec
              </Button>
            </form>
            <div className="mt-3">
              <FormError
                message={
                  simulateState.error ??
                  simulateState.fieldErrors?._form ??
                  simulateState.fieldErrors?.outcome
                }
              />
            </div>
          </div>
        )}

        {/*
         * Tant que la commande n'est pas encore validée par un paiement, le
         * lecteur doit pouvoir revenir dessus — passer une commande par
         * erreur (mauvais format, changement d'avis) n'avait auparavant
         * aucune issue.
         */}
        <div className="border-border mt-6 border-t pt-5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => setConfirmCancelOpen(true)}
          >
            <XCircle aria-hidden />
            Annuler la commande
          </Button>
          <div className="mt-2">
            <FormError
              message={
                cancelState.error ??
                cancelState.fieldErrors?._form ??
                cancelState.fieldErrors?.orderNumber
              }
            />
          </div>
        </div>

        <form ref={cancelFormRef} action={cancelAction}>
          <input type="hidden" name="orderNumber" value={orderNumber} />
        </form>

        <ConfirmDialog
          open={confirmCancelOpen}
          title="Annuler cette commande ?"
          description={`La commande ${orderNumber} sera annulée et ne pourra plus être réglée. Cette action est définitive.`}
          confirmLabel="Annuler la commande"
          isPending={cancelPending}
          onConfirm={() => {
            setConfirmCancelOpen(false);
            cancelFormRef.current?.requestSubmit();
          }}
          onCancel={() => setConfirmCancelOpen(false)}
        />
      </div>
    </section>
  );
}

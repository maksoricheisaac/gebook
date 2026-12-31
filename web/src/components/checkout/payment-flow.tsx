"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { CreditCard, ExternalLink, FlaskConical, ShieldCheck } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import { formatPrice } from "@gebook/shared/utils/format";
import {
  cancelOrderAction,
  type CancelOrderFormState,
} from "@/src/lib/actions/order-actions";
import {
  simulatePaymentAction,
  startPaymentAction,
  verifyPaymentAction,
  type PaymentFormState,
  type VerifyPaymentState,
} from "@/src/lib/actions/payment-actions";
import {
  canStartPayment,
  paymentStage,
  type PaymentStage,
} from "@gebook/shared/domain/checkout-state";
import {
  SIMULATION_PROVIDER_CODE,
  type Payment,
  type PaymentChannel,
} from "@gebook/shared/domain/payment-shared";
import {
  PaymentStatusScreen,
  type PaymentRecap,
} from "@/src/components/checkout/payment-status-screen";
import { cn } from "@gebook/shared/utils/utils";

const initialState: PaymentFormState = {};
const initialVerifyState: VerifyPaymentState = {};
const initialCancelState: CancelOrderFormState = {};

/**
 * Étape 3 du tunnel — le règlement, dans tous ses états.
 *
 * Trois règles commandent ce composant, et aucune n'est négociable :
 *
 * 1. L'écran affiché se déduit de l'état **serveur** (`paymentStage()`), jamais
 *    d'un retour de navigation. Revenir d'une page prestataire ne prouve rien.
 * 2. « Paiement confirmé » n'apparaît que sur un statut de commande que seule
 *    une notification signée (ou une interrogation directe du prestataire) fait
 *    basculer. Aucun accès n'est ouvert ici.
 * 3. Tant qu'une tentative est en vol, aucun nouveau règlement n'est proposé :
 *    inviter à payer pendant qu'une demande est en cours, c'est inviter à payer
 *    deux fois.
 *
 * Deux écrans du document ne sont pas des états serveur mais des états de cette
 * page, et c'est volontaire : « Initialisation » est le temps que dure la
 * demande d'ouverture de paiement, « Vérification en cours » celui que dure
 * l'interrogation du prestataire. Les afficher autrement reviendrait à inventer
 * un statut que l'API ne connaît pas.
 */
export function PaymentFlow({
  orderNumber,
  orderStatus,
  totalAmount,
  itemsLabel,
  payments,
  channels,
}: {
  orderNumber: string;
  orderStatus: string;
  totalAmount: string;
  /** « Les Eaux du Kouilou, EPUB », ou le décompte sur plusieurs articles. */
  itemsLabel: string;
  payments: Payment[];
  /** Opérateurs proposés par le prestataire. Vide : aucun choix à faire. */
  channels: PaymentChannel[];
}) {
  const router = useRouter();
  const stage = paymentStage(orderStatus, payments);

  const [startState, startAction, startPending] = useActionState(
    startPaymentAction,
    initialState,
  );
  const [verifyState, verifyAction, verifyPending] = useActionState(
    verifyPaymentAction,
    initialVerifyState,
  );

  // Après un échec ou une annulation, le lecteur demande explicitement à
  // reprendre : le formulaire ne réapparaît pas tout seul sous un message
  // d'échec, ce qui ferait disparaître la raison de l'échec de l'écran.
  const [retrying, setRetrying] = useState(false);

  const inFlight = payments.find(
    (payment) => payment.status === "initialized" || payment.status === "pending",
  );

  const recap: PaymentRecap = { orderNumber, items: itemsLabel, totalAmount };

  /*
   * Tant qu'une demande est en attente chez le lecteur, la page se relit
   * d'elle-même : c'est le webhook du prestataire qui fait basculer la
   * commande, et sans cela l'écran resterait figé sur « Validez sur votre
   * téléphone » alors que le paiement est déjà confirmé.
   *
   * Le rythme et le nombre de relectures sont une décision d'interface — le
   * document marque les durées « à fixer » et le contrôleur demande
   * explicitement au frontend de borner ses appels (`payments.controller.ts`).
   * Passé ce quota, la relecture s'arrête et le bouton de vérification prend le
   * relais : une page ouverte toute la nuit ne doit pas interroger l'API
   * indéfiniment.
   */
  useAutoRefresh(stage === "awaiting_customer" && !verifyPending, router.refresh);

  if (verifyPending) {
    return (
      <PaymentStatusScreen
        tone="waiting"
        spin
        label="Vérification en cours"
        title="Nous vérifions auprès de l’opérateur"
        message="Cela prend en général moins d’une minute. Ne payez pas une seconde fois."
        recap={recap}
      />
    );
  }

  // L'opérateur n'a pas répondu : l'issue est inconnue, pas échouée. Proposer
  // un nouveau paiement ici risquerait un double débit.
  if (verifyState.unreachable) {
    return (
      <PaymentStatusScreen
        tone="unknown"
        label="Statut inconnu"
        title="L’opérateur ne répond pas"
        message="Nous ne connaissons pas encore le résultat. Si vous avez validé sur votre téléphone, ne payez pas à nouveau : votre commande sera mise à jour dès que l’opérateur aura répondu, et vous en serez averti par e-mail."
        recap={recap}
        actions={
          <>
            {inFlight && (
              <VerifyButton
                action={verifyAction}
                orderNumber={orderNumber}
                paymentId={inFlight.id}
                label="Vérifier à nouveau"
              />
            )}
            <Button asChild variant="outline" size="lg">
              <Link href={`/my-orders`}>Suivre ma commande</Link>
            </Button>
          </>
        }
      />
    );
  }

  if (startPending) {
    return (
      <PaymentStatusScreen
        tone="waiting"
        spin
        label="Envoi en cours"
        title="Nous contactons votre opérateur"
        message="La demande part à l’instant. Gardez cette page ouverte."
        recap={recap}
      />
    );
  }

  if (stage === "succeeded") {
    return (
      <PaymentStatusScreen
        tone="success"
        label="Paiement confirmé"
        title="Votre paiement est confirmé"
        message="La transaction a été validée et votre commande est enregistrée."
        recap={recap}
        actions={
          <Button asChild size="lg">
            <Link href={`/payment/${orderNumber}/confirmation`}>
              Voir ma confirmation
            </Link>
          </Button>
        }
      />
    );
  }

  if (stage === "initializing") {
    return (
      <PaymentStatusScreen
        tone="waiting"
        label="Initialisation"
        title="Votre demande attend l’opérateur"
        message="La demande a été ouverte mais l’opérateur ne l’a pas encore prise en compte. Vérifiez où elle en est."
        recap={recap}
        actions={
          inFlight && (
            <VerifyButton
              action={verifyAction}
              orderNumber={orderNumber}
              paymentId={inFlight.id}
              label="Vérifier"
            />
          )
        }
      >
        <FormError message={verifyState.error} />
      </PaymentStatusScreen>
    );
  }

  if (stage === "awaiting_customer" && inFlight) {
    return (
      <PaymentStatusScreen
        tone="waiting"
        label="En attente"
        /*
         * L'icône dit la même chose que le texte : un téléphone quand la
         * confirmation s'y joue, un indicateur d'attente quand nous ne savons
         * pas d'où viendra la réponse. Dessiner un téléphone à quelqu'un qui
         * n'en attend aucun message, c'est la version illustrée du mensonge
         * que la phrase vient d'éviter.
         */
        spin={channels.length === 0 && !inFlight.checkoutUrl}
        /*
         * Trois attentes différentes, trois façons de la décrire.
         *
         * Avec une page de paiement, le lecteur doit s'y rendre. Avec un
         * opérateur Mobile Money, la demande part sur son téléphone et il y
         * saisit son code. Sans aucun opérateur à choisir (`channels` vide),
         * nous ne savons pas par où la confirmation arrivera : lui annoncer un
         * message sur son téléphone serait lui faire attendre quelque chose
         * qui ne viendra peut-être jamais, et le pousser à repayer. L'écran
         * dit alors seulement ce qui est sûr — la demande est ouverte, la
         * réponse se fait attendre.
         */
        title={
          inFlight.checkoutUrl
            ? "Terminez le paiement chez votre opérateur"
            : channels.length === 0
              ? "Votre paiement est en cours"
              : "Validez sur votre téléphone"
        }
        message={
          inFlight.checkoutUrl
            ? "Le paiement se termine sur la page de votre opérateur, puis revenez ici."
            : channels.length === 0
              ? "La demande est ouverte chez votre prestataire. Gardez cette page : elle se met à jour dès qu’il répond."
              : "Une demande de paiement a été envoyée sur votre téléphone. Saisissez votre code secret pour la confirmer."
        }
        recap={recap}
        actions={
          <>
            <VerifyButton
              action={verifyAction}
              orderNumber={orderNumber}
              paymentId={inFlight.id}
              label="J’ai validé, vérifier"
            />
            {/*
             * Le document écrit « Annuler le paiement ». L'API n'a pas cette
             * notion : `POST /orders/:n/cancel` annule la **commande**, et
             * définitivement — elle ne pourra plus être réglée. Le bouton porte
             * donc l'effet réel. L'écran « Annulé » du document, avec son
             * « Reprendre le paiement », reste atteignable : c'est le cas où
             * c'est le prestataire qui rapporte une annulation, la commande
             * demeurant payable.
             */}
            <CancelOrderButton orderNumber={orderNumber} label="Annuler la commande" />
          </>
        }
      >
        {/*
         * `checkoutUrl` est vide sur un push direct (MTN Bénin…) mais NON vide
         * sur Wave, Orange Money, Djamo ou carte : sans cette redirection,
         * aucun paiement n'a lieu sur ces canaux.
         */}
        {inFlight.checkoutUrl && (
          <a
            href={inFlight.checkoutUrl}
            className="text-primary mt-6 inline-flex items-center gap-2 text-sm font-semibold hover:underline"
          >
            <ExternalLink aria-hidden className="size-4" />
            Reprendre le paiement chez le prestataire
          </a>
        )}

        {inFlight.providerCode === SIMULATION_PROVIDER_CODE && (
          <SimulationPanel paymentId={inFlight.id} orderNumber={orderNumber} />
        )}

        <FormError message={verifyState.error} />
      </PaymentStatusScreen>
    );
  }

  if (stage === "not_payable") {
    return (
      <PaymentStatusScreen
        tone="neutral"
        label="Sans suite"
        title="Cette commande n’attend plus de paiement"
        message="Son statut actuel est indiqué sur son détail. Aucun règlement ne peut plus y être rattaché."
        recap={recap}
        actions={
          <Button asChild variant="outline" size="lg">
            <Link href="/my-orders">Voir mes commandes</Link>
          </Button>
        }
      />
    );
  }

  // Échec ou annulation : l'écran dit d'abord ce qui s'est passé, et ne
  // repropose le formulaire que sur demande explicite.
  if (!retrying && (stage === "failed" || stage === "cancelled")) {
    return (
      <OutcomeScreen stage={stage} recap={recap} onRetry={() => setRetrying(true)} />
    );
  }

  return (
    <MethodChoice
      orderNumber={orderNumber}
      totalAmount={totalAmount}
      itemsLabel={itemsLabel}
      channels={channels}
      action={startAction}
      state={startState}
      pending={startPending}
      canStart={canStartPayment(stage)}
    />
  );
}

/** Écrans « Échoué » et « Annulé » du document validé. */
function OutcomeScreen({
  stage,
  recap,
  onRetry,
}: {
  stage: Extract<PaymentStage, "failed" | "cancelled">;
  recap: PaymentRecap;
  onRetry: () => void;
}) {
  if (stage === "cancelled") {
    return (
      <PaymentStatusScreen
        tone="neutral"
        label="Annulé"
        title="Vous avez annulé le paiement"
        message="Rien n’a été débité. Votre livre vous attend si vous changez d’avis."
        recap={recap}
        actions={
          <>
            <Button type="button" size="lg" onClick={onRetry}>
              Reprendre le paiement
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/books">Parcourir le catalogue</Link>
            </Button>
          </>
        }
      />
    );
  }

  return (
    <PaymentStatusScreen
      tone="danger"
      label="Échoué"
      title="Le paiement n’a pas abouti"
      message={
        /*
         * L'e-mail de refus est envoyé par GeBook (`TransactionalMailService`,
         * vérifié : « Paiement échoué — commande … »), pas par l'opérateur. Ce
         * que l'opérateur envoie ou non de son côté, nous n'en savons rien —
         * l'attribuer serait promettre un message sur lequel nous n'avons
         * aucune prise.
         */
        <>Aucun montant n’a été débité. Nous vous avons envoyé le détail par e-mail.</>
      }
      recap={recap}
      actions={
        <>
          {/*
           * Le document propose « Réessayer » puis « Changer de moyen de
           * paiement ». Les deux mèneraient ici au même écran : l'opérateur
           * choisi n'est conservé nulle part, il n'y a donc rien à « refaire à
           * l'identique ». Un seul bouton, qui dit ce qu'il fait.
           */}
          <Button type="button" size="lg" onClick={onRetry}>
            Choisir un moyen de paiement
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/my-orders">Suivre ma commande</Link>
          </Button>
        </>
      }
    />
  );
}

/**
 * Écran 3 — « Comment souhaitez-vous payer ? »
 *
 * Les opérateurs viennent du prestataire (`GET /payments/channels`) : aucun
 * n'est écrit en dur, puisque la liste dépend du compte marchand et des pays
 * réellement ouverts. Le bouton de paiement vit dans la colonne de droite,
 * comme le document le montre, et reste relié au formulaire par son attribut
 * `form` — un bouton qui ne soumettrait rien serait exactement le bouton
 * décoratif que la mission interdit.
 */
function MethodChoice({
  orderNumber,
  totalAmount,
  itemsLabel,
  channels,
  action,
  state,
  pending,
  canStart,
}: {
  orderNumber: string;
  totalAmount: string;
  itemsLabel: string;
  channels: PaymentChannel[];
  action: (payload: FormData) => void;
  state: PaymentFormState;
  pending: boolean;
  canStart: boolean;
}) {
  const [channelCode, setChannelCode] = useState("");
  const activeChannel = channels.find((channel) => channel.code === channelCode);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:gap-14">
      <div className="min-w-0">
        {/*
         * Poser une question en n'offrant aucune réponse est une incohérence
         * que le lecteur voit tout de suite : sans opérateur à choisir, il ne
         * lui reste qu'à régler.
         */}
        <h1 className="type-page text-secondary text-balance">
          {channels.length === 0
            ? "Réglez votre commande"
            : "Comment souhaitez-vous payer ?"}
        </h1>

        <form id="payment-form" action={action} className="mt-8 space-y-6">
          <input type="hidden" name="orderNumber" value={orderNumber} />

          {/*
           * Tous les prestataires n'ont pas la notion d'opérateur : le choix
           * vient de `listChannels()`, que le contrat de pilote déclare
           * facultative. Quand il n'y en a aucun, l'écran n'affiche pas de
           * sélecteur vide et ne bloque surtout pas le règlement —
           * `providerChannel` est optionnel sur `POST /payments`, et le
           * numéro de téléphone retombe sur celui du compte. C'est exactement
           * ce que `PaymentsService.listChannels()` décrit.
           *
           * Rien n'est dit ici sur la raison de cette absence : l'API renvoie
           * la même liste vide qu'un pilote sans canaux ou qu'un prestataire
           * injoignable. Annoncer « réessayez dans quelques minutes » serait
           * faux dans le premier cas, « aucun opérateur à choisir » dans le
           * second.
           */}
          {channels.length > 0 && (
            <fieldset>
              <legend className="sr-only">Moyen de paiement</legend>
              <div className="grid gap-2.5">
                {channels.map((channel) => (
                  <ChannelOption
                    key={channel.code}
                    channel={channel}
                    isSelected={channel.code === channelCode}
                    onSelect={() => setChannelCode(channel.code)}
                  />
                ))}
              </div>
              {state.fieldErrors?.providerChannel && (
                <p className="text-destructive mt-2 text-sm">
                  {state.fieldErrors.providerChannel}
                </p>
              )}
            </fieldset>
          )}

          {/*
           * Le numéro n'est demandé qu'une fois l'opérateur choisi : le
           * libellé du champ nomme alors le réseau, et c'est ce numéro-là qui
           * recevra la demande.
           */}
          {activeChannel && (
            <div className="pl-0 sm:pl-9">
              <Field
                id="customerPhone"
                label={`Numéro ${activeChannel.label}`}
                hint="La demande de paiement sera envoyée à ce numéro."
                required
                error={state.fieldErrors?.customerPhone}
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
               * champ n'apparaît que pour ces réseaux-là : le demander à tout
               * le monde ferait échouer les autres.
               */}
              {activeChannel.otpRequired && (
                <div className="mt-4">
                  <Field
                    id="otp"
                    label="Code de confirmation"
                    hint={
                      activeChannel.otpInstructions ||
                      "Votre opérateur exige un code à générer sur votre téléphone avant de payer."
                    }
                    required
                    error={state.fieldErrors?.otp}
                  >
                    <Input
                      name="otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={20}
                    />
                  </Field>
                </div>
              )}
            </div>
          )}

          <FormError
            message={
              state.error ?? state.fieldErrors?._form ?? state.fieldErrors?.orderNumber
            }
          />
        </form>

        <p className="text-muted-foreground mt-8 flex items-start gap-2 text-sm leading-relaxed">
          <ShieldCheck aria-hidden className="text-success mt-0.5 size-4 shrink-0" />
          GeBook ne vous demandera jamais votre code secret par message ou par téléphone.
        </p>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="card-surface p-6">
          <h2 className="type-panel text-secondary">Votre commande</h2>
          <p className="text-muted-foreground mt-4 text-sm text-pretty">{itemsLabel}</p>

          <dl className="border-border mt-5 space-y-2.5 border-t pt-5 text-sm">
            <div className="border-border flex items-baseline justify-between gap-3">
              <dt className="text-secondary font-semibold">Total à payer</dt>
              <dd className="font-heading text-secondary tnum text-xl font-semibold">
                {formatPrice(totalAmount)}
              </dd>
            </div>
          </dl>

          <div className="mt-5">
            <Button
              type="submit"
              form="payment-form"
              size="lg"
              className="w-full"
              isLoading={pending}
              disabled={
                // Un opérateur reste à choisir tant qu'il y en a à choisir ;
                // sans canal, il n'y a rien de plus à attendre du lecteur.
                !canStart || (channels.length > 0 && channelCode === "")
              }
            >
              {!pending && <CreditCard aria-hidden />}
              {/*
               * Le libellé dit le montant : un « Payer » seul laisse le doute
               * sur ce qui va être débité, au moment précis où ce doute coûte le
               * plus cher.
               */}
              {pending ? "Envoi de la demande…" : `Payer ${formatPrice(totalAmount)}`}
            </Button>
          </div>

          <p className="type-secondary mt-4">
            En payant, vous acceptez les{" "}
            <Link href="/terms-of-sale" className="underline underline-offset-4">
              conditions générales de vente
            </Link>
            .
          </p>
        </div>
      </aside>
    </div>
  );
}

function ChannelOption({
  channel,
  isSelected,
  onSelect,
}: {
  channel: PaymentChannel;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const inputId = `channel-${channel.code}`;

  return (
    <label
      htmlFor={inputId}
      className={cn(
        "rounded-field flex cursor-pointer items-center gap-4 border p-4",
        "transition-[border-color,background-color] duration-[var(--duration-fast)]",
        "has-focus-visible:ring-ring/40 has-focus-visible:ring-[3px]",
        isSelected
          ? "border-primary bg-primary/[0.04]"
          : "border-border hover:border-border-strong hover:bg-paper-100/60",
      )}
    >
      <input
        id={inputId}
        type="radio"
        name="providerChannel"
        value={channel.code}
        checked={isSelected}
        onChange={onSelect}
        className="sr-only"
      />
      <span
        aria-hidden
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border-2",
          isSelected ? "border-primary bg-primary" : "border-border-strong",
        )}
      >
        {isSelected && <span className="size-1.5 rounded-full bg-white" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        {/*
         * Le pays partage la ligne du nom, et non la colonne de droite : placé
         * à droite de la rangée entière, il prenait sa part de largeur à la
         * ligne d'explication, qui tombait alors à cinq lignes sous 390 px.
         * Ici il ne dispute l'espace qu'au nom de l'opérateur, qui est court.
         *
         * Il n'est affiché que parce qu'il distingue réellement deux réseaux
         * homonymes — « MTN » congolais et béninois dans le même compte.
         */}
        <span className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="text-secondary text-[0.9375rem] font-semibold">
            {channel.label}
          </span>
          <span className="type-secondary shrink-0">{channel.countryName}</span>
        </span>
        {/*
         * Le document validé décrit chaque moyen sous son nom (« Validation par
         * code sur votre téléphone », « Visa ou Mastercard »). L'API ne dit rien
         * de tel : d'un canal elle connaît son libellé, son pays, sa devise et
         * la seule chose qui change le formulaire — l'exigence d'un code
         * préalable. Écrire « Validation par code secret sur votre téléphone »
         * sous « Carte bancaire » serait faux ; la ligne ne paraît donc que
         * lorsqu'il y a quelque chose de vrai à dire.
         */}
        {channel.otpRequired && (
          <span className="type-secondary">
            {channel.otpInstructions ||
              "Un code à générer sur votre téléphone est demandé avant le paiement."}
          </span>
        )}
      </span>
    </label>
  );
}

function VerifyButton({
  action,
  orderNumber,
  paymentId,
  label,
}: {
  action: (payload: FormData) => void;
  orderNumber: string;
  paymentId: string;
  label: string;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="orderNumber" value={orderNumber} />
      <input type="hidden" name="paymentId" value={paymentId} />
      <Button type="submit" size="lg" className="w-full">
        {label}
      </Button>
    </form>
  );
}

function CancelOrderButton({
  orderNumber,
  label,
}: {
  orderNumber: string;
  label: string;
}) {
  const [cancelState, cancelAction, cancelPending] = useActionState(
    cancelOrderAction,
    initialCancelState,
  );
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <>
      <Button type="button" variant="outline" size="lg" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <FormError
        message={
          cancelState.error ??
          cancelState.fieldErrors?._form ??
          cancelState.fieldErrors?.orderNumber
        }
      />

      <form ref={formRef} action={cancelAction}>
        <input type="hidden" name="orderNumber" value={orderNumber} />
      </form>

      <ConfirmDialog
        open={open}
        title="Annuler cette commande ?"
        description={`La commande ${orderNumber} sera annulée et ne pourra plus être réglée. Cette action est définitive.`}
        confirmLabel="Annuler la commande"
        isPending={cancelPending}
        onConfirm={() => {
          setOpen(false);
          formRef.current?.requestSubmit();
        }}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

/**
 * Prestataire de simulation, en développement uniquement.
 *
 * Traité visuellement comme ce qu'il est — hachuré et à part — pour ne jamais
 * être confondu avec un moyen de paiement réel. Les boutons demandent au pilote
 * factice d'émettre une notification, qui suit ensuite le chemin de
 * vérification habituel, signature comprise : rien n'est marqué payé par
 * raccourci.
 */
function SimulationPanel({
  paymentId,
  orderNumber,
}: {
  paymentId: string;
  orderNumber: string;
}) {
  const [simulateState, simulateAction, simulatePending] = useActionState(
    simulatePaymentAction,
    initialState,
  );

  return (
    <div className="border-warning/40 bg-warning-muted/50 rounded-card mt-8 border p-4 text-left">
      <p className="text-secondary flex items-start gap-2 text-sm font-semibold">
        <FlaskConical aria-hidden className="text-warning mt-0.5 size-4 shrink-0" />
        Prestataire de simulation — environnement de développement
      </p>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed text-pretty">
        Les boutons ci-dessous demandent au prestataire de simulation d’émettre une
        notification, exactement comme le ferait un vrai prestataire. Aucun montant n’est
        débité.
      </p>

      <form action={simulateAction} className="mt-4 flex flex-wrap gap-3">
        <input type="hidden" name="paymentId" value={paymentId} />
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
  );
}

/** Rythme et quota de relecture automatique — voir le commentaire de `PaymentFlow`. */
const REFRESH_INTERVAL_MS = 8_000;
const REFRESH_LIMIT = 20;

function useAutoRefresh(active: boolean, refresh: () => void): void {
  // La fonction de relecture est tenue à jour dans un effet, et non pendant le
  // rendu : la lire pendant le rendu n'est pas sûr, et la mettre en dépendance
  // de l'intervalle le relancerait à chaque rendu — l'horloge repartirait de
  // zéro sans jamais arriver au bout.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!active) return;

    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      if (ticks > REFRESH_LIMIT) {
        window.clearInterval(timer);
        return;
      }
      refreshRef.current();
    }, REFRESH_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [active]);
}

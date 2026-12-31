"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";

import { useCart } from "@/src/components/providers/cart-provider";
import { DELIVERY_REQUIREMENTS } from "@/src/components/catalog/format-selector";
import { FormatOption } from "@/src/components/catalog/format-option";
import { Button } from "@gebook/shared/ui/button";
import { FormError } from "@gebook/shared/ui/field";
import { Skeleton } from "@gebook/shared/ui/states";
import { CartSummaryCard } from "@/src/components/checkout/cart-summary-card";
import {
  cartLineSubtotal,
  groupByTenant,
  type CartLine,
} from "@gebook/shared/domain/cart-shared";
import { checkoutCartAction } from "@/src/lib/actions/order-actions";
import { fetchWorkFormatsAction } from "@/src/lib/actions/catalog-actions";
import type { WorkFormat } from "@gebook/shared/domain/api-types";
import {
  formatPrice,
  deliveryTypeLabel,
  formatTypeLabel,
} from "@gebook/shared/utils/format";
import { resolveAssetUrl } from "@gebook/shared/utils/assets";

/**
 * Étape 1 du tunnel d'achat — « Vérifiez votre achat ».
 *
 * Composant client unique pour toute la page : le panier (`localStorage`,
 * `useCart()`) n'existe que côté client, et le passage à la commande a besoin
 * d'un contrôle direct de l'ordre des opérations (vider le panier seulement
 * après un succès confirmé — voir `checkoutCartAction`).
 *
 * Le document validé décrit un récapitulatif **à un article**, avec le choix du
 * format encore ouvert. Le panier du dépôt est multi-article et multi-éditeur.
 * L'écran tient les deux sans mentir sur le total : un article seul reçoit la
 * mise en page du document, le choix de format compris ; plusieurs articles
 * reçoivent la même coquille, la même colonne « Votre commande » et le même
 * bouton, avec la liste des lignes à la place de la liste des formats.
 *
 * Aucun montant affiché ici ne fait autorité : `POST /orders` recalcule tout
 * depuis la base (règle métier n° 12). C'est pourquoi la ligne « Frais »
 * du document n'apparaît pas à cette étape — aucune commande n'existe encore,
 * donc aucun frais n'a été calculé, et le document lui-même marque la règle de
 * frais « à confirmer ».
 */
export function CartRecap({ isAuthenticated }: { isAuthenticated: boolean }) {
  const cart = useCart();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]> | undefined>();
  const [delivery, setDelivery] = useState<Record<string, string>>({});
  /*
   * Formats relus, accompagnés du slug qui les a produits. Les garder ensemble
   * évite de remettre l'état à zéro dans l'effet : un panier qui change
   * d'article rend simplement la liste précédente caduque, sans rendu
   * supplémentaire.
   */
  const [loaded, setLoaded] = useState<{ slug: string; formats: WorkFormat[] } | null>(
    null,
  );
  const [isSwitching, startSwitch] = useTransition();
  const formatGroupId = useId();

  /*
   * Les autres formats de l'ouvrage sont relus au catalogue public : le panier
   * ne connaît que celui déjà choisi. L'appel n'a de sens que sur un article
   * seul — à plusieurs, « changer de format » ne désigne rien.
   */
  const singleSlug = cart.lines.length === 1 ? cart.lines[0]!.workSlug : null;

  useEffect(() => {
    if (!singleSlug) return;

    let cancelled = false;

    void fetchWorkFormatsAction(singleSlug).then((result) => {
      if (cancelled || !result.formats) return;
      setLoaded({ slug: singleSlug, formats: result.formats });
    });

    return () => {
      cancelled = true;
    };
  }, [singleSlug]);

  // Tant que `localStorage` n'a pas été lu, `cart.lines` vaut toujours `[]` —
  // ce n'est pas encore une preuve que le panier est vide. Afficher l'état
  // « vide » ici afficherait, à chaque rechargement, un message trompeur à
  // quelqu'un dont le panier est en réalité plein (bug réel constaté en
  // navigateur : flash de « Votre panier est vide » avant que la lecture ne
  // rattrape l'affichage).
  if (!cart.isHydrated) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:gap-14">
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (cart.lines.length === 0) {
    return (
      <div className="border-border bg-card mx-auto mt-14 max-w-lg rounded-card border border-dashed p-10 text-center">
        <ShoppingBag aria-hidden className="text-ink-300 mx-auto size-10" />
        <p className="text-secondary mt-4 font-semibold">Votre panier est vide.</p>
        <p className="text-muted-foreground mt-1.5 text-sm">
          Parcourez le catalogue pour ajouter des œuvres.
        </p>
        <Button asChild className="mt-5">
          <Link href="/livres">Parcourir le catalogue</Link>
        </Button>
      </div>
    );
  }

  const single = cart.lines.length === 1 ? cart.lines[0]! : null;
  const alternatives = loaded?.slug === singleSlug ? loaded.formats : [];
  // Ne promettre un changement de format que lorsqu'il y en a réellement un :
  // un ouvrage publié en un seul format ne doit pas annoncer une alternative
  // inexistante.
  const canSwitchFormat = single !== null && alternatives.length > 1;

  // Une seule adresse/contact pour toute la commande (l'API n'en accepte
  // qu'une par commande, quel que soit le nombre de lignes) : la plus
  // exigeante des lignes du panier détermine ce qui est demandé.
  const requirement = cart.lines
    .map((line) => DELIVERY_REQUIREMENTS[line.deliveryType])
    .reduce<"address" | "contact" | undefined>((acc, req) => {
      if (acc === "address" || req === "address")
        return req === "address" ? "address" : acc;
      return acc ?? req;
    }, undefined);

  const handleContinue = (): void => {
    if (!isAuthenticated) {
      // Étape 2 du tunnel : l'identification s'insère ici, et ramène au
      // récapitulatif une fois faite.
      router.push(`/connexion?retour=${encodeURIComponent("/panier")}`);
      return;
    }

    setError(undefined);
    setFieldErrors(undefined);

    startTransition(async () => {
      const result = await checkoutCartAction(
        cart.lines.map((line) => ({
          workFormatId: line.workFormatId,
          quantity: line.quantity,
        })),
        delivery,
      );

      if (!result.orderNumber) {
        setError(result.error ?? "Une erreur est survenue. Veuillez réessayer.");
        setFieldErrors(result.fieldErrors);
        return;
      }

      cart.clear();
      router.push(`/paiement/${result.orderNumber}`);
    });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:gap-14">
      <div className="min-w-0 space-y-8">
        <header>
          <h1 className="type-page text-secondary">Vérifiez votre achat</h1>
          <p className="type-lead mt-3">
            {canSwitchFormat
              ? "Vous pouvez encore changer de format."
              : "Vérifiez votre sélection avant de passer au paiement. Les œuvres de plusieurs éditeurs peuvent cohabiter dans le même panier."}
          </p>
        </header>

        {single ? (
          <SingleArticle
            line={single}
            alternatives={alternatives}
            groupId={formatGroupId}
            isSwitching={isSwitching}
            startSwitch={startSwitch}
          />
        ) : (
          <MultipleArticles lines={cart.lines} />
        )}

        {requirement && isAuthenticated && (
          <DeliveryFieldsControlled
            requirement={requirement}
            values={delivery}
            onChange={setDelivery}
            fieldErrors={fieldErrors}
          />
        )}
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <CartSummaryCard
          actions={
            <>
              <FormError message={error} />
              <Button
                type="button"
                size="lg"
                isLoading={isPending}
                onClick={handleContinue}
              >
                {isAuthenticated ? "Continuer" : "Se connecter pour continuer"}
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href={single ? `/livres/${single.workSlug}` : "/livres"}>
                  {single ? "Revenir au livre" : "Continuer mes achats"}
                </Link>
              </Button>
            </>
          }
        />
      </aside>
    </div>
  );
}

/**
 * Récapitulatif à un article : le choix du format reste ouvert, comme le
 * document validé le montre.
 *
 * Les autres formats sont relus au catalogue public (`fetchWorkFormatsAction`),
 * parce que le panier ne connaît que celui déjà choisi. Tant qu'ils ne sont pas
 * revenus, la ligne s'affiche telle quelle : aucune promesse de changement
 * n'est faite avant d'être tenable, et un catalogue injoignable laisse l'achat
 * possible au format déjà sélectionné.
 */
function SingleArticle({
  line,
  alternatives,
  groupId,
  isSwitching,
  startSwitch,
}: {
  line: CartLine;
  alternatives: WorkFormat[];
  groupId: string;
  isSwitching: boolean;
  startSwitch: (action: () => void) => void;
}) {
  const cart = useCart();

  const handleSelect = (format: WorkFormat): void => {
    startSwitch(() => {
      cart.replaceFormat(line.workFormatId, {
        ...line,
        workFormatId: format.id,
        formatType: format.formatType,
        formatLabel: format.label,
        deliveryType: format.deliveryType,
        price: format.price,
      });
    });
  };

  return (
    <div className="space-y-8">
      <section className="border-border rounded-card border p-4">
        <h2 className="sr-only">Article</h2>
        <CartLineRow line={line} withControls />
      </section>

      {/*
       * Le choix reste ouvert tant qu'il y a réellement un choix : un ouvrage
       * publié en un seul format n'affiche pas une liste à une entrée, qui
       * ferait croire à une alternative inexistante.
       */}
      {alternatives.length > 1 && (
        <section>
          <h2 className="type-panel text-secondary mb-4">Format</h2>
          <div className="grid gap-2.5">
            {alternatives.map((format) => (
              <FormatOption
                key={format.id}
                format={format}
                isSelected={format.id === line.workFormatId}
                inputId={`${groupId}-${format.id}`}
                name="cartFormat"
                onSelect={() => handleSelect(format)}
                disabled={isSwitching}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Panier à plusieurs articles : les lignes, groupées par éditeur vendeur. */
function MultipleArticles({ lines }: { lines: CartLine[] }) {
  return (
    <div className="space-y-8">
      {groupByTenant(lines).map((group) => (
        <section key={group.tenantSlug}>
          <h2 className="type-panel text-secondary mb-3">{group.tenantName}</h2>
          <ul className="divide-border border-border divide-y rounded-card border">
            {group.lines.map((line) => (
              <li key={line.workFormatId} className="p-4">
                <CartLineRow line={line} withControls />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CartLineRow({
  line,
  withControls = false,
}: {
  line: CartLine;
  withControls?: boolean;
}) {
  const cart = useCart();
  const cover = resolveAssetUrl(line.coverPath);

  return (
    <div className="flex gap-4">
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- vignette de panier, pas d'optimisation nécessaire
        <img
          src={cover}
          alt=""
          className="ring-border bg-paper-100 h-20 w-14 shrink-0 rounded-cover object-cover ring-1"
        />
      ) : (
        <span
          aria-hidden
          className="bg-paper-200 text-ink-500 grid h-20 w-14 shrink-0 place-items-center rounded-cover text-xs"
        >
          —
        </span>
      )}

      <div className="min-w-0 flex-1">
        <Link
          href={`/livres/${line.workSlug}`}
          className="text-secondary line-clamp-2 text-sm font-semibold hover:underline"
        >
          {line.workTitle}
        </Link>
        <p className="type-secondary mt-1">
          {line.authorName} · {line.formatLabel ?? formatTypeLabel(line.formatType)}
        </p>
        <p className="type-secondary">{deliveryTypeLabel(line.deliveryType)}</p>

        {withControls && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="border-border inline-flex items-center rounded-field border">
              <button
                type="button"
                aria-label="Diminuer la quantité"
                className="hover:bg-paper-100 grid size-8 place-items-center"
                onClick={() => cart.setQuantity(line.workFormatId, line.quantity - 1)}
              >
                <Minus aria-hidden className="size-3.5" />
              </button>
              <span className="tnum w-8 text-center text-sm font-medium">
                {line.quantity}
              </span>
              <button
                type="button"
                aria-label="Augmenter la quantité"
                className="hover:bg-paper-100 grid size-8 place-items-center"
                onClick={() => cart.setQuantity(line.workFormatId, line.quantity + 1)}
              >
                <Plus aria-hidden className="size-3.5" />
              </button>
            </div>

            <button
              type="button"
              className="text-destructive inline-flex items-center gap-1 text-sm hover:underline"
              onClick={() => cart.removeItem(line.workFormatId)}
            >
              <Trash2 aria-hidden className="size-3.5" />
              Supprimer
            </button>
          </div>
        )}
      </div>

      <span className="text-secondary tnum shrink-0 text-sm font-semibold">
        {formatPrice(cartLineSubtotal(line))}
      </span>
    </div>
  );
}

/**
 * Version contrôlée de `DeliveryFields` (non gérée par un `<form>` natif ici,
 * puisque le passage à la commande appelle `checkoutCartAction` directement
 * plutôt que via `useActionState`/`<form action>` — voir le commentaire de
 * `checkoutCartAction`).
 */
function DeliveryFieldsControlled({
  requirement,
  values,
  onChange,
  fieldErrors,
}: {
  requirement: "address" | "contact";
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  fieldErrors?: Record<string, string[]>;
}) {
  const set = (name: string, value: string): void =>
    onChange({ ...values, [name]: value });

  const firstError = (name: string) => fieldErrors?.[name]?.[0];

  return (
    <fieldset className="border-border bg-paper-100/70 space-y-4 rounded-card border p-5">
      <legend className="text-secondary px-1 text-sm font-semibold">
        {requirement === "address"
          ? "Où livrer votre commande ?"
          : "Qui vient retirer la commande ?"}
      </legend>

      <LabeledInput
        label="Nom du destinataire"
        error={firstError("recipientName")}
        value={values.recipientName ?? ""}
        onChange={(v) => set("recipientName", v)}
      />
      <LabeledInput
        label="Téléphone"
        error={firstError("deliveryPhone")}
        value={values.deliveryPhone ?? ""}
        onChange={(v) => set("deliveryPhone", v)}
      />

      {requirement === "address" && (
        <>
          <LabeledInput
            label="Pays"
            error={firstError("deliveryCountry")}
            value={values.deliveryCountry ?? "Congo"}
            onChange={(v) => set("deliveryCountry", v)}
          />
          <LabeledInput
            label="Ville"
            error={firstError("deliveryCity")}
            value={values.deliveryCity ?? ""}
            onChange={(v) => set("deliveryCity", v)}
          />
          <LabeledInput
            label="Adresse"
            error={firstError("deliveryAddress")}
            value={values.deliveryAddress ?? ""}
            onChange={(v) => set("deliveryAddress", v)}
          />
        </>
      )}
    </fieldset>
  );
}

function LabeledInput({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <label className="block">
      <span className="text-secondary mb-1 block text-sm font-medium">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="border-border focus:ring-ring/40 w-full rounded-field border bg-white px-3 py-2 text-sm focus:ring-[3px] focus:outline-none"
      />
      {error && <span className="text-destructive mt-1 block text-xs">{error}</span>}
    </label>
  );
}

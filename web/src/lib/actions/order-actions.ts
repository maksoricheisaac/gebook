"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { apiBaseUrl } from "@/src/lib/server/api";
import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";
import {
  parseFormData,
  parseInput,
  toApiFieldErrors,
} from "@/src/lib/actions/form-validation";
import {
  checkoutCartSchema,
  DELIVERY_FIELDS,
  purchaseReturnSchema,
  purchaseSchema,
} from "@/src/lib/actions/order.schema";
import { cancelOrderSchema } from "@/src/lib/actions/payment.schema";

export interface PurchaseFormState {
  error?: string;
  /** Erreurs de validation renvoyées par l'API, indexées par champ. */
  fieldErrors?: Record<string, string[]>;
}

export interface CancelOrderFormState {
  error?: string;
  /** Erreur de saisie par champ — ici seulement `orderNumber`. */
  fieldErrors?: Record<string, string>;
}

/**
 * Annulation par le lecteur, tant que sa commande n'a pas encore été validée
 * par un paiement (`OrdersService.cancel()`, audit pré-production — il
 * n'existait auparavant aucun moyen de revenir sur une commande passée par
 * erreur). Même raisonnement que `purchaseAction` : le cookie de session vit
 * sur l'origine du frontend, un appel direct du navigateur vers l'API ne le
 * porterait pas.
 */
export async function cancelOrderAction(
  _previous: CancelOrderFormState,
  formData: FormData,
): Promise<CancelOrderFormState> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return { error: "Votre session a expiré. Veuillez vous reconnecter." };
  }

  const parsed = parseFormData(cancelOrderSchema, formData);
  if (!parsed.ok) {
    return { fieldErrors: parsed.fieldErrors };
  }

  const { orderNumber } = parsed.data;

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(
    `${apiBaseUrl()}/orders/${encodeURIComponent(orderNumber)}/cancel`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
    },
  );

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    return {
      error: payload?.message ?? "Une erreur est survenue. Veuillez réessayer.",
    };
  }

  revalidatePath(`/payment/${orderNumber}`);
  revalidatePath("/my-orders");
  return {};
}

/**
 * Lien de connexion qui ramène au format choisi, quand la session a expiré.
 *
 * Seuls le format et le slug sont relus ici — la vérification de session passe
 * avant celle du formulaire, et le reste n'a pas encore été validé. Ces deux
 * valeurs finissent dans une URL : une valeur hors forme attendue ne produit
 * aucun lien de redirectTo, plutôt qu'un lien forgé.
 */
function loginReturnPath(formData: FormData): string {
  const parsed = parseFormData(purchaseReturnSchema, formData);
  if (!parsed.ok || !parsed.data.workSlug) {
    return "/login";
  }

  const redirectTo = `/books/${parsed.data.workSlug}?format=${parsed.data.workFormatId}`;
  return `/login?redirect=${encodeURIComponent(redirectTo)}`;
}

/**
 * Ne garde que les champs de remise renseignés.
 *
 * Le schéma ramène déjà un champ vide à `undefined` ; les retirer de l'objet
 * envoyé évite qu'une clé à `undefined` devienne `null` en JSON et fasse
 * rejeter une commande purement numérique, pour laquelle l'API n'attend aucune
 * adresse. Ce n'est pas cette fonction qui décide si une adresse est requise :
 * c'est `OrdersService`, selon le mode de remise du format commandé.
 */
function onlyFilled(
  delivery: Partial<Record<(typeof DELIVERY_FIELDS)[number], string | undefined>>,
): Record<string, string> {
  const filled: Record<string, string> = {};
  for (const field of DELIVERY_FIELDS) {
    const value = delivery[field];
    if (value !== undefined) {
      filled[field] = value;
    }
  }
  return filled;
}

/**
 * Achat immédiat d'un format, en Server Action — même raisonnement que la
 * connexion dans `auth-actions.ts` : le cookie de session vit sur l'origine du
 * frontend, un appel direct du navigateur vers l'API ne le porterait pas.
 *
 * Aucune règle métier n'est reproduite ici. En particulier, ce n'est pas cette
 * fonction qui décide si une adresse est requise : elle transmet ce que le
 * formulaire a collecté, et c'est `OrdersService` qui tranche selon le mode de
 * remise du format commandé.
 */
export async function purchaseAction(
  _previous: PurchaseFormState,
  formData: FormData,
): Promise<PurchaseFormState> {
  // La session d'abord : sans elle, rien de ce que contient ce formulaire ne
  // sera envoyé, et faire corriger une adresse à quelqu'un qu'on s'apprête à
  // renvoyer vers la page de connexion lui ferait saisir deux fois la même
  // chose.
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    // Filet de sécurité : la session a pu expirer entre le chargement de la page
    // et le clic. Le format choisi voyage jusqu'à la connexion, comme au premier
    // essai.
    redirect(loginReturnPath(formData));
  }

  const parsed = parseFormData(purchaseSchema, formData);
  if (!parsed.ok) {
    // `workFormatId` et `workSlug` ne correspondent à aucun champ visible : le
    // format se choisit dans une liste, le slug est caché. Leur message doit
    // donc s'afficher en tête de formulaire, pas à côté d'un champ absent.
    const {
      workFormatId: formatError,
      workSlug: slugError,
      ...fields
    } = parsed.fieldErrors;
    const mapped = toApiFieldErrors(fields);
    return {
      ...mapped,
      error: formatError ?? slugError ?? mapped.error,
    };
  }

  // `workSlug` n'est pas transmis à l'API : il n'a servi qu'au lien de redirectTo,
  // et `onlyFilled()` ne retient de toute façon que les champs de remise.
  const { workFormatId } = parsed.data;

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
    },
    body: JSON.stringify({
      items: [{ workFormatId, quantity: 1 }],
      ...onlyFilled(parsed.data),
    }),
  });

  const payload = (await response.json().catch(() => null)) as {
    orderNumber?: string;
    message?: string;
    errors?: Record<string, string[]>;
  } | null;

  if (!response.ok || !payload?.orderNumber) {
    return {
      error: payload?.message ?? "Une erreur est survenue. Veuillez réessayer.",
      fieldErrors: payload?.errors,
    };
  }

  redirect(`/payment/${payload.orderNumber}`);
}

export interface CheckoutCartResult {
  orderNumber?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

/**
 * Checkout du panier (mission — Tâche 5) : réutilise exactement le même
 * `POST /orders` que `purchaseAction`, avec plusieurs lignes — l'API accepte
 * déjà ça (`CreateOrderDto.items`, panier multi-tenant, `OrdersService.create()`).
 *
 * Ne redirige pas elle-même (contrairement à `purchaseAction`) : le panier vit
 * en `localStorage`, côté client — seul l'appelant (la page `/cart`) peut le
 * vider, et seulement après un succès confirmé. Rediriger ici viderait l'ordre
 * des opérations : le panier serait perdu même en cas d'échec réseau après
 * l'appel.
 */
export async function checkoutCartAction(
  items: { workFormatId: string; quantity: number }[],
  delivery: Record<string, string>,
): Promise<CheckoutCartResult> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return { error: "Vous devez être connecté pour finaliser votre commande." };
  }

  // Le panier vit en `localStorage`, côté client : son contenu arrive par le
  // réseau au même titre qu'un `FormData`, et se forge aussi facilement.
  const parsed = parseInput(checkoutCartSchema, { items, delivery });
  if (!parsed.ok) {
    return { error: parsed.message };
  }

  const cleanDelivery = onlyFilled(parsed.data.delivery);

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
    },
    body: JSON.stringify({ items: parsed.data.items, ...cleanDelivery }),
  });

  const payload = (await response.json().catch(() => null)) as {
    orderNumber?: string;
    message?: string;
    errors?: Record<string, string[]>;
  } | null;

  if (!response.ok || !payload?.orderNumber) {
    return {
      error: payload?.message ?? "Une erreur est survenue. Veuillez réessayer.",
      fieldErrors: payload?.errors,
    };
  }

  return { orderNumber: payload.orderNumber };
}

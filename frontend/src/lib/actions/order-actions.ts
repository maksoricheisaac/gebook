"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { apiBaseUrl } from "@/src/lib/server/api";
import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";
import { parseFormData } from "@/src/lib/actions/form-validation";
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
  const parsed = parseFormData(cancelOrderSchema, formData);
  if (!parsed.ok) {
    return { fieldErrors: parsed.fieldErrors };
  }

  const { orderNumber } = parsed.data;

  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return { error: "Votre session a expiré. Veuillez vous reconnecter." };
  }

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

  revalidatePath(`/paiement/${orderNumber}`);
  revalidatePath("/mes-commandes");
  return {};
}

/**
 * Champs de remise acceptés par `POST /orders`.
 *
 * Ils ne sont transmis que s'ils sont renseignés : envoyer une adresse vide sur
 * une commande purement numérique la ferait rejeter par la validation de l'API.
 */
const DELIVERY_FIELDS = [
  "recipientName",
  "deliveryPhone",
  "deliveryCountry",
  "deliveryCity",
  "deliveryDistrict",
  "deliveryAddress",
  "deliveryLandmark",
] as const;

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
  const workFormatId = formData.get("workFormatId");
  const workSlug = formData.get("workSlug");

  if (typeof workFormatId !== "string" || !workFormatId) {
    return { error: "Veuillez choisir un format." };
  }

  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    // Filet de sécurité : la session a pu expirer entre le chargement de la page
    // et le clic. Le format choisi voyage jusqu'à la connexion, comme au premier
    // essai.
    redirect(
      typeof workSlug === "string"
        ? `/connexion?retour=${encodeURIComponent(`/livres/${workSlug}?format=${workFormatId}`)}`
        : "/connexion",
    );
  }

  const delivery: Record<string, string> = {};
  for (const field of DELIVERY_FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string" && value.trim() !== "") {
      delivery[field] = value.trim();
    }
  }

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
      ...delivery,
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

  redirect(`/paiement/${payload.orderNumber}`);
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
 * en `localStorage`, côté client — seul l'appelant (la page `/panier`) peut le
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

  const cleanDelivery: Record<string, string> = {};
  for (const field of DELIVERY_FIELDS) {
    const value = delivery[field];
    if (typeof value === "string" && value.trim() !== "") {
      cleanDelivery[field] = value.trim();
    }
  }

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
    },
    body: JSON.stringify({ items, ...cleanDelivery }),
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

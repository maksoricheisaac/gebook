"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { apiBaseUrl } from "@/src/lib/server/api";
import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";
import { parseFormData } from "@/src/lib/actions/form-validation";
import {
  simulatePaymentSchema,
  startPaymentSchema,
} from "@/src/lib/actions/payment.schema";

export interface PaymentFormState {
  /** Erreur globale : refus de l'API, session expirée, panne réseau. */
  error?: string;
  /**
   * Erreur par nom de champ (`customerPhone`, `providerChannel`), affichée
   * à côté du champ fautif plutôt qu'en bloc au-dessus du formulaire. La clé
   * `_form` porte une erreur de saisie qui ne vise aucun champ précis.
   */
  fieldErrors?: Record<string, string>;
}

/**
 * Paiement en Server Actions, pour la même raison que la commande dans
 * `order-actions.ts` : le cookie de session vit sur l'origine du frontend, un
 * appel direct du navigateur vers l'API ne le porterait pas.
 *
 * Aucune règle métier n'est reproduite ici. En particulier, ces actions ne
 * décident jamais qu'un paiement a réussi : elles relaient une demande, et c'est
 * la notification signée du prestataire qui fait foi côté API.
 */
async function postToApi(
  path: string,
  body: unknown,
): Promise<{ ok: true; data: unknown } | { ok: false; message: string }> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return { ok: false, message: "Votre session a expiré. Veuillez vous reconnecter." };
  }

  const origin = (await headers()).get("origin") ?? "";

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
    },
    body: JSON.stringify(body),
  });

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const record = (payload ?? {}) as { message?: string };
    return {
      ok: false,
      message: record.message ?? "Une erreur est survenue. Veuillez réessayer.",
    };
  }

  return { ok: true, data: payload };
}

/**
 * Ouvre une tentative de paiement pour une commande.
 *
 * La saisie est validée par `startPaymentSchema` (zod) avant tout appel
 * réseau : un numéro manifestement invalide reçoit un message à côté du champ,
 * sans aller-retour. Cette validation ne remplace pas celle de l'API — le
 * montant, la propriété de la commande et l'existence du réseau chez le
 * prestataire restent tranchés côté serveur.
 *
 * Un champ vide n'est pas envoyé du tout, plutôt qu'envoyé vide : l'API
 * applique alors son propre repli (le numéro enregistré sur le compte du
 * lecteur) au lieu de refuser une chaîne vide.
 */
export async function startPaymentAction(
  _previous: PaymentFormState,
  formData: FormData,
): Promise<PaymentFormState> {
  const parsed = parseFormData(startPaymentSchema, formData);
  if (!parsed.ok) {
    return { fieldErrors: parsed.fieldErrors };
  }

  const { orderNumber, customerPhone, providerChannel, otp } = parsed.data;

  const result = await postToApi("/payments", {
    orderNumber,
    ...(customerPhone ? { customerPhone } : {}),
    ...(providerChannel ? { providerChannel } : {}),
    ...(otp ? { otp } : {}),
  });
  if (!result.ok) {
    return { error: result.message };
  }

  const { checkoutUrl } = (result.data ?? {}) as { checkoutUrl?: string | null };

  // Un prestataire réel héberge sa propre page de paiement : le lecteur y est
  // envoyé, et reviendra sur cette commande une fois l'opération terminée.
  if (checkoutUrl) {
    redirect(checkoutUrl);
  }

  revalidatePath(`/paiement/${orderNumber}`);
  return {};
}

/**
 * Demande au prestataire de simulation d'émettre une notification de règlement.
 *
 * Réservée au développement : l'API refuse cet appel en production et n'accepte
 * que le pilote factice. La notification produite suit le chemin de vérification
 * habituel, signature comprise — rien n'est marqué comme payé par raccourci.
 */
export async function simulatePaymentAction(
  _previous: PaymentFormState,
  formData: FormData,
): Promise<PaymentFormState> {
  const parsed = parseFormData(simulatePaymentSchema, formData);
  if (!parsed.ok) {
    return { fieldErrors: parsed.fieldErrors };
  }

  const { paymentId, orderNumber, outcome } = parsed.data;

  const result = await postToApi(`/payments/${paymentId}/simulate`, { outcome });
  if (!result.ok) {
    return { error: result.message };
  }

  revalidatePath(`/paiement/${orderNumber}`);
  return {};
}

"use client";

import { useActionState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";
import {
  verifyPaymentAction,
  type VerifyPaymentState,
} from "@/src/lib/actions/payment-actions";

const initialState: VerifyPaymentState = {};

/**
 * « Vérifier maintenant » du document validé, hors du tunnel d'achat.
 *
 * Le bouton ne conclut rien : il relaie la demande à
 * `PaymentsService.syncStatus()`, qui interroge le prestataire et fait suivre
 * l'issue par le même chemin de vérification que les notifications signées.
 * Aucun accès n'est ouvert ici, et un retour sans erreur ne vaut pas
 * « paiement réussi » — c'est la page, relue, qui dit l'état.
 *
 * Les deux issues sont distinguées, parce qu'elles ne demandent pas la même
 * chose au lecteur : un prestataire injoignable (503) se réessaie plus tard, un
 * refus se lit.
 */
export function VerifyPaymentButton({
  orderNumber,
  paymentId,
  variant = "default",
}: {
  orderNumber: string;
  paymentId: string;
  variant?: "default" | "outline";
}) {
  const [state, action, pending] = useActionState(verifyPaymentAction, initialState);

  return (
    <form action={action} className="w-full">
      <input type="hidden" name="orderNumber" value={orderNumber} />
      <input type="hidden" name="paymentId" value={paymentId} />

      <Button type="submit" variant={variant} disabled={pending} className="w-full">
        {pending ? (
          <Loader2 aria-hidden className="animate-spin" />
        ) : (
          <RefreshCw aria-hidden />
        )}
        {pending ? "Vérification…" : "Vérifier maintenant"}
      </Button>

      {state.unreachable && (
        <p role="status" className="type-meta mt-2 text-pretty">
          L’opérateur est momentanément injoignable. Votre paiement n’est pas perdu :
          réessayez dans quelques minutes.
        </p>
      )}
      {state.error && (
        <p role="alert" className="text-destructive mt-2 text-sm text-pretty">
          {state.error}
        </p>
      )}
    </form>
  );
}

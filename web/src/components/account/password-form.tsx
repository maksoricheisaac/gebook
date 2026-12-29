"use client";

import { useActionState } from "react";
import { Check, Loader2 } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import {
  changePasswordAction,
  type AccountFormState,
} from "@/src/lib/actions/account-actions";

const initialState: AccountFormState = {};

/**
 * Changement de mot de passe (`POST /auth/me/password`).
 *
 * La règle affichée sous le champ est celle que l'API applique — huit
 * caractères, une majuscule, une minuscule, un chiffre — et non celle, plus
 * souple, qu'écrit le document validé : annoncer moins que ce qui sera exigé
 * ferait refuser un mot de passe conforme à la consigne lue.
 *
 * La conséquence est annoncée avant l'envoi : les autres sessions tombent. Un
 * mot de passe changé doit fermer l'accès à quiconque détenait le précédent, et
 * c'est bien ce que fait `AuthService.changePassword()`.
 */
export function PasswordForm() {
  const [state, formAction, pending] = useActionState(changePasswordAction, initialState);

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.error} />

      <Field
        id="mdp-actuel"
        label="Mot de passe actuel"
        required
        error={state.fieldErrors?.currentPassword?.[0]}
      >
        <Input name="currentPassword" type="password" autoComplete="current-password" />
      </Field>

      <Field
        id="mdp-nouveau"
        label="Nouveau mot de passe"
        hint="8 caractères minimum, dont une majuscule, une minuscule et un chiffre."
        required
        error={state.fieldErrors?.newPassword?.[0]}
      >
        <Input name="newPassword" type="password" autoComplete="new-password" />
      </Field>

      <Field
        id="mdp-confirmation"
        label="Confirmer le nouveau mot de passe"
        required
        error={state.fieldErrors?.newPasswordConfirmation?.[0]}
      >
        <Input
          name="newPasswordConfirmation"
          type="password"
          autoComplete="new-password"
        />
      </Field>

      <p className="type-meta text-pretty">
        Vos autres appareils connectés seront déconnectés. Celui-ci reste connecté.
      </p>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 aria-hidden className="animate-spin" />}
          {pending ? "Mise à jour…" : "Mettre à jour le mot de passe"}
        </Button>

        {state.saved && (
          <p
            role="status"
            className="text-success-foreground flex items-center gap-1.5 text-sm font-medium"
          >
            <Check aria-hidden className="size-4" />
            Mot de passe mis à jour
          </p>
        )}
      </div>
    </form>
  );
}

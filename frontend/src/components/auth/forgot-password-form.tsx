"use client";

import { useActionState } from "react";
import { MailCheck } from "lucide-react";

import { Button } from "@/src/components/ui/button";
import { Field, FormError } from "@/src/components/ui/field";
import { Input } from "@/src/components/ui/input";
import {
  requestPasswordResetAction,
  type PasswordResetFormState,
} from "@/src/lib/actions/auth-actions";

const initialState: PasswordResetFormState = {};

/**
 * Demande d'un lien de réinitialisation.
 *
 * La confirmation ne dit **jamais** si l'adresse correspond à un compte. Elle
 * est volontairement formulée au conditionnel (« si un compte existe ») :
 * l'API refuse de révéler quelles adresses sont inscrites, et un message plus
 * précis ici reconstituerait exactement ce qu'elle protège — il suffirait
 * d'essayer des adresses pour savoir lesquelles ont un compte.
 *
 * Pour la même raison, le formulaire disparaît après l'envoi : laisser le champ
 * ouvert inviterait à essayer l'adresse suivante.
 */
export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(
    requestPasswordResetAction,
    initialState,
  );

  if (state.sentAt) {
    return (
      <div className="space-y-5 text-center">
        <div className="bg-muted mx-auto flex size-16 items-center justify-center rounded-full">
          <MailCheck aria-hidden className="text-accent-strong size-8" />
        </div>
        <p className="text-secondary text-sm leading-relaxed" role="status">
          Si un compte existe pour cette adresse, un lien de réinitialisation vient d’y
          être envoyé. Il est valable une heure.
        </p>
        <p className="text-muted-foreground text-sm">
          Pensez à regarder dans vos indésirables. Votre mot de passe actuel reste valable
          tant que vous n’en avez pas choisi un nouveau.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.error} />

      <Field
        id="email"
        label="Adresse e-mail"
        hint="Celle de votre compte GeBook."
        required
        error={state.fieldErrors?.email?.[0]}
      >
        <Input name="email" type="email" autoComplete="email" autoFocus />
      </Field>

      <Button type="submit" size="lg" isLoading={pending} className="w-full">
        {pending ? "Envoi en cours…" : "Recevoir un lien"}
      </Button>
    </form>
  );
}

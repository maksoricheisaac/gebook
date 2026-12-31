"use client";

import { useActionState, useState } from "react";

import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import {
  resetPasswordAction,
  type PasswordResetFormState,
} from "@/src/lib/actions/auth-actions";
import { PasswordInput } from "@gebook/shared/ui/password-input";
import { PasswordRules } from "@gebook/shared/ui/password-rules";

const initialState: PasswordResetFormState = {};

/**
 * Choix du nouveau mot de passe, depuis le lien reçu par e-mail.
 *
 * Le jeton voyage en champ caché et part en `POST`, jamais en `GET` : un lien
 * cliqué depuis un client mail est parfois pré-chargé par un filtre antispam,
 * ce qui consommerait le jeton à usage unique avant même l'ouverture de la
 * page par son destinataire — même raisonnement que `VerifyEmailForm`.
 *
 * En cas de succès, l'action redirige vers la connexion : l'API n'ouvre
 * volontairement aucune session ici, le lien prouvant la possession de la
 * boîte mail et non le second facteur.
 */
export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, initialState);
  const [password, setPassword] = useState("");

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="token" value={token} />

      <FormError message={state.error ?? state.fieldErrors?.token?.[0]} />

      <Field
        id="password"
        label="Nouveau mot de passe"
        required
        error={state.fieldErrors?.password?.[0]}
      >
        <PasswordInput
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoFocus
        />
      </Field>

      <PasswordRules password={password} />

      <Field
        id="passwordConfirmation"
        label="Confirmer le mot de passe"
        required
        error={state.fieldErrors?.passwordConfirmation?.[0]}
      >
        <PasswordInput name="passwordConfirmation" autoComplete="new-password" />
      </Field>

      <Button type="submit" size="lg" isLoading={pending} className="w-full">
        {pending ? "Enregistrement…" : "Changer mon mot de passe"}
      </Button>

      {/*
       * Dit avant l'envoi, pas après : changer de mot de passe déconnecte tous
       * les appareils, y compris celui qu'on est en train d'utiliser. Mieux
       * vaut le savoir avant de cliquer.
       */}
      <p className="text-muted-foreground text-sm">
        Vos autres appareils seront déconnectés, et vous devrez vous reconnecter avec ce
        nouveau mot de passe.
      </p>
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";

import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import { registerAction, type AuthFormState } from "@/src/lib/actions/auth-actions";
import { PasswordInput } from "@gebook/shared/ui/password-input";
import { PasswordRules } from "@gebook/shared/ui/password-rules";
import { TurnstileWidget } from "./turnstile-widget";

const initialState: AuthFormState = {};

export function RegisterForm({
  redirectTo,
  inCheckout = false,
}: {
  redirectTo?: string;
  /** La création de compte est l'étape 2 bis d'un achat en cours. */
  inCheckout?: boolean;
}) {
  const [state, formAction, pending] = useActionState(registerAction, initialState);
  const [password, setPassword] = useState("");

  return (
    <form action={formAction} className="space-y-5">
      {redirectTo && <input type="hidden" name="redirect" value={redirectTo} />}

      <FormError message={state.error} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="firstName"
          label="Prénom"
          required
          error={state.fieldErrors?.firstName?.[0]}
        >
          <Input name="firstName" autoComplete="given-name" autoFocus />
        </Field>

        <Field
          id="lastName"
          label="Nom"
          optional
          error={state.fieldErrors?.lastName?.[0]}
        >
          <Input name="lastName" autoComplete="family-name" />
        </Field>
      </div>

      <Field
        id="email"
        label="Adresse e-mail"
        hint="Elle servira à retrouver vos commandes."
        required
        error={state.fieldErrors?.email?.[0]}
      >
        <Input name="email" type="email" autoComplete="email" />
      </Field>

      <Field
        id="password"
        label="Mot de passe"
        required
        error={state.fieldErrors?.password?.[0]}
      >
        <PasswordInput
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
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

      <div>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="acceptTerms"
            required
            className="accent-primary mt-0.5 size-4.5 shrink-0 cursor-pointer"
          />
          <span className="text-secondary leading-relaxed">
            J’accepte les{" "}
            <a
              href="/terms-of-use"
              target="_blank"
              className="text-primary underline-offset-4 hover:underline"
            >
              conditions d’utilisation
            </a>{" "}
            de GeBook et le traitement de mes données pour le suivi de mes commandes,
            conformément à la{" "}
            <a
              href="/privacy"
              target="_blank"
              className="text-primary underline-offset-4 hover:underline"
            >
              politique de confidentialité
            </a>
            .
          </span>
        </label>
        {state.fieldErrors?.acceptTerms?.[0] && (
          <p role="alert" className="text-destructive mt-2 text-sm">
            {state.fieldErrors.acceptTerms[0]}
          </p>
        )}
      </div>

      <TurnstileWidget />

      <Button type="submit" size="lg" isLoading={pending} className="w-full">
        {/*
         * Dans le tunnel d'achat, le libellé dit où l'on va : on ne se connecte
         * pas pour se connecter, on se connecte pour finir son achat. C'est la
         * formulation du document validé.
         */}
        {pending
          ? "Création du compte…"
          : inCheckout
            ? "Créer mon compte et continuer"
            : "Créer mon compte"}
      </Button>
    </form>
  );
}

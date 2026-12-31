"use client";

import { useActionState } from "react";
import Link from "next/link";

import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import { loginAction, type AuthFormState } from "@/src/lib/actions/auth-actions";
import { PasswordInput } from "./password-input";
import { TurnstileWidget } from "./turnstile-widget";

const initialState: AuthFormState = {};

export function LoginForm({
  redirectTo,
  inCheckout = false,
}: {
  redirectTo?: string;
  /** L'identification est l'étape 2 d'un achat en cours. */
  inCheckout?: boolean;
}) {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  return (
    <form action={formAction} className="space-y-5">
      {redirectTo && <input type="hidden" name="redirect" value={redirectTo} />}

      <FormError message={state.error} />

      <Field
        id="email"
        label="Adresse e-mail"
        required
        error={state.fieldErrors?.email?.[0]}
      >
        <Input
          name="email"
          type="email"
          autoComplete="email"
          /* Le premier champ prend le focus : sur une page dont la connexion est
             l'unique objet, faire cliquer l'utilisateur est une étape de trop. */
          autoFocus
        />
      </Field>

      <div className="space-y-1.5">
        <Field
          id="password"
          label="Mot de passe"
          required
          error={state.fieldErrors?.password?.[0]}
        >
          <PasswordInput name="password" autoComplete="current-password" />
        </Field>

        {/*
         * Contre le champ, et non en bas du formulaire : c'est au moment où le
         * mot de passe ne revient pas qu'on cherche cette issue, pas après
         * avoir parcouru tout le reste.
         */}
        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-muted-foreground hover:text-primary text-xs underline-offset-4 hover:underline"
          >
            Mot de passe oublié ?
          </Link>
        </div>
      </div>

      <TurnstileWidget />

      <Button type="submit" size="lg" isLoading={pending} className="w-full">
        {/*
         * Dans le tunnel d'achat, le libellé dit où l'on va : on ne se connecte
         * pas pour se connecter, on se connecte pour finir son achat. C'est la
         * formulation du document validé.
         */}
        {pending
          ? "Connexion en cours…"
          : inCheckout
            ? "Se connecter et continuer"
            : "Se connecter"}
      </Button>
    </form>
  );
}

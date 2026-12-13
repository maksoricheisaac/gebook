"use client";

import { useActionState, useState } from "react";
import { KeyRound } from "lucide-react";

import { Button } from "@/src/components/ui/button";
import { Field, FormError } from "@/src/components/ui/field";
import { Input } from "@/src/components/ui/input";
import { PasswordInput } from "@/src/components/auth/password-input";
import { PasswordRules } from "@/src/components/auth/password-rules";
import { createSuperadminAction } from "@/src/lib/actions/setup-actions";
import type { AuthFormState } from "@/src/lib/actions/auth-actions";

const initialState: AuthFormState = {};

/**
 * Formulaire de l'assistant de configuration initiale.
 *
 * Reprend la structure de `RegisterForm` — mêmes règles de mot de passe, mêmes
 * messages d'erreur affichés sous le bon champ — avec un champ en plus : le
 * jeton de configuration (`SETUP_TOKEN`), sans lequel l'API refuse la création
 * même si tout le reste du formulaire est valide.
 */
export function SuperadminForm() {
  const [state, formAction, pending] = useActionState(
    createSuperadminAction,
    initialState,
  );
  const [password, setPassword] = useState("");

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.error} />

      <Field
        id="token"
        label="Jeton de configuration"
        hint="Communiqué séparément, généralement via la variable SETUP_TOKEN du serveur."
        required
        error={state.fieldErrors?.token?.[0]}
      >
        <div className="relative">
          <KeyRound
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          />
          <Input name="token" autoComplete="off" className="pl-10" />
        </div>
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="firstName"
          label="Prénom"
          required
          error={state.fieldErrors?.firstName?.[0]}
        >
          <Input name="firstName" autoComplete="given-name" />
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

      <Button type="submit" size="lg" isLoading={pending} className="w-full">
        {pending ? "Création du compte…" : "Créer le compte superadmin"}
      </Button>
    </form>
  );
}

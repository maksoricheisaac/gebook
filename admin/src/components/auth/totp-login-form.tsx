"use client";

import { useActionState, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import {
  verifyRecoveryCodeAction,
  verifyTotpAction,
  type AuthFormState,
} from "@/src/lib/actions/auth-actions";

const initialState: AuthFormState = {};

/**
 * Dernière étape d'une connexion protégée par TOTP.
 *
 * Deux formulaires dans un seul composant, et pas deux pages : la bascule vers
 * un code de récupération doit rester à un clic, sans navigation. Quelqu'un qui
 * arrive ici a déjà saisi son mot de passe, et s'il découvre à ce moment-là
 * qu'il n'a plus son téléphone, le faire repartir d'une autre URL (donc d'une
 * nouvelle étape intermédiaire, donc d'une nouvelle saisie de mot de passe)
 * serait la pire réponse possible.
 *
 * Chaque mode a son propre `useActionState` : un message d'erreur portant sur
 * le code à six chiffres n'a aucun sens une fois passé au code de récupération,
 * et un état partagé le laisserait affiché.
 */
export function TotpLoginForm({ redirectTo }: { redirectTo?: string }) {
  const [mode, setMode] = useState<"totp" | "recovery">("totp");

  const [totpState, totpFormAction, totpPending] = useActionState(
    verifyTotpAction,
    initialState,
  );
  const [recoveryState, recoveryFormAction, recoveryPending] = useActionState(
    verifyRecoveryCodeAction,
    initialState,
  );

  if (mode === "recovery") {
    return (
      <div className="space-y-6">
        <form action={recoveryFormAction} className="space-y-5">
          {redirectTo && <input type="hidden" name="redirect" value={redirectTo} />}

          <FormError message={recoveryState.error} />

          <Field
            id="recovery-code"
            label="Code de récupération"
            required
            error={recoveryState.fieldErrors?.code?.[0]}
            hint="L’un des dix codes remis lors de l’activation. Chacun ne sert qu’une fois."
          >
            <Input
              name="code"
              type="text"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={11}
              placeholder="ABCDE-FGHJK"
              className="text-center text-lg tracking-[0.2em] uppercase"
              autoFocus
            />
          </Field>

          <Button type="submit" size="lg" isLoading={recoveryPending} className="w-full">
            {recoveryPending ? "Vérification en cours…" : "Utiliser ce code"}
          </Button>
        </form>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => setMode("totp")}
        >
          <ShieldCheck aria-hidden />
          J’ai retrouvé mon application
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form action={totpFormAction} className="space-y-5">
        {redirectTo && <input type="hidden" name="redirect" value={redirectTo} />}

        <FormError message={totpState.error} />

        <Field
          id="totp-code"
          label="Code de vérification"
          required
          error={totpState.fieldErrors?.code?.[0]}
          hint="6 chiffres, affichés par votre application d’authentification."
        >
          <Input
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="123 456"
            className="text-center text-lg tracking-[0.3em] tabular-nums"
            autoFocus
          />
        </Field>

        <Button type="submit" size="lg" isLoading={totpPending} className="w-full">
          {totpPending ? "Vérification en cours…" : "Valider le code"}
        </Button>
      </form>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => setMode("recovery")}
      >
        <KeyRound aria-hidden />
        Je n’ai plus accès à mon application
      </Button>
    </div>
  );
}

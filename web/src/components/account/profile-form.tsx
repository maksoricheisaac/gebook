"use client";

import { useActionState } from "react";
import { Check, Loader2 } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import {
  updateProfileAction,
  type AccountFormState,
} from "@/src/lib/actions/account-actions";
import type { CurrentUser } from "@gebook/shared/domain/auth-shared";

const initialState: AccountFormState = {};

/**
 * « Mon profil » — informations personnelles (`PATCH /auth/me`).
 *
 * Trois champs, parce que l'API n'en accepte que trois. Le document validé en
 * montre deux de plus, qui ne sont pas construits ici :
 *
 * - une **photo de profil** : la table `users` n'a aucune colonne pour la
 *   porter, et aucune route ne la téléverse. L'initiale tient ce rôle, comme
 *   partout ailleurs dans l'espace ;
 * - un **téléphone** : la colonne existe (`users.phone`) mais `UpdateProfileDto`
 *   ne l'accepte pas et `AuthUserResponse` ne la rend pas. Un champ qui ne
 *   s'enregistre pas serait pire que son absence.
 *
 * L'adresse e-mail est modifiable, mais la note sous le champ dit ce qui se
 * passe vraiment : le changement est immédiat, et c'est la nouvelle adresse qui
 * sert ensuite à se connecter. Le document promet un lien de confirmation
 * préalable ; l'API ne l'envoie pas (tâche B8).
 */
export function ProfileForm({ user }: { user: CurrentUser }) {
  const [state, formAction, pending] = useActionState(updateProfileAction, initialState);

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.error} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="profil-prenom"
          label="Prénom"
          required
          error={state.fieldErrors?.firstName?.[0]}
        >
          <Input
            name="firstName"
            defaultValue={user.firstName}
            autoComplete="given-name"
          />
        </Field>

        <Field
          id="profil-nom"
          label="Nom"
          optional
          error={state.fieldErrors?.lastName?.[0]}
        >
          <Input
            name="lastName"
            defaultValue={user.lastName ?? ""}
            autoComplete="family-name"
          />
        </Field>
      </div>

      <Field
        id="profil-email"
        label="Adresse e-mail"
        hint="Elle sert à vous connecter et à recevoir vos reçus. Le changement prend effet immédiatement."
        required
        error={state.fieldErrors?.email?.[0]}
      >
        <Input name="email" type="email" defaultValue={user.email} autoComplete="email" />
      </Field>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 aria-hidden className="animate-spin" />}
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>

        {state.saved && (
          <p
            role="status"
            className="text-success-foreground flex items-center gap-1.5 text-sm font-medium"
          >
            <Check aria-hidden className="size-4" />
            Modifications enregistrées
          </p>
        )}
      </div>
    </form>
  );
}

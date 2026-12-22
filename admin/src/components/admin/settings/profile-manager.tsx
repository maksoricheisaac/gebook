"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { KeyRound, ShieldCheck, UserRound } from "lucide-react";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Field, FormError } from "@/src/components/ui/field";
import { Input } from "@/src/components/ui/input";
import type { CurrentUser } from "@gebook/shared/domain/auth-shared";
import { useProfile } from "./use-profile";
import {
  EMPTY_PASSWORD,
  PROFILE_ROLE_LABELS,
  passwordSchema,
  profileSchema,
  type PasswordFormValues,
  type ProfileFormValues,
} from "./profile.schema";

/**
 * Profil de l'administrateur connecté (brief §8) : ses informations
 * personnelles et son mot de passe, jamais son rôle — `UpdateProfileDto`
 * côté API ne l'accepte de toute façon pas. Deux formulaires directement
 * visibles plutôt que derrière une modale : contrairement aux autres modules,
 * il n'y a ici qu'un seul enregistrement possible (« soi-même »), la logique
 * « créer/modifier une ligne parmi d'autres » qui justifie les modales
 * ailleurs ne s'applique pas.
 */
export function ProfileManager({ user }: { user: CurrentUser }) {
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: user.firstName,
      lastName: user.lastName ?? "",
      email: user.email,
    },
  });

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: EMPTY_PASSWORD,
  });

  const { profileMutation, passwordMutation } = useProfile({
    onProfileSaved: (updated) => {
      setProfileError(null);
      profileForm.reset({
        firstName: updated.firstName,
        lastName: updated.lastName ?? "",
        email: updated.email,
      });
    },
    onProfileError: setProfileError,
    onPasswordChanged: () => {
      setPasswordError(null);
      passwordForm.reset(EMPTY_PASSWORD);
    },
    onPasswordError: setPasswordError,
  });

  return (
    <div className="space-y-6">
      <AdminPanel
        title="Informations personnelles"
        description="Votre identité et votre adresse e-mail de connexion."
      >
        <div className="mb-5 flex items-center gap-4">
          <span
            aria-hidden
            className="bg-secondary text-secondary-foreground grid size-14 place-items-center rounded-full text-lg font-semibold"
          >
            {user.firstName.trim().charAt(0).toUpperCase() || "?"}
          </span>
          <div>
            <p className="text-secondary text-sm font-semibold">
              {user.firstName} {user.lastName ?? ""}
            </p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {user.roles.map((role) => (
                <Badge key={role} variant="neutral">
                  {PROFILE_ROLE_LABELS[role] ?? role}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        <form
          onSubmit={profileForm.handleSubmit((values) => profileMutation.mutate(values))}
          className="space-y-5"
        >
          <FormError message={profileError ?? undefined} />

          <div className="grid gap-5 md:grid-cols-2">
            <Field
              id="profile-first-name"
              label="Prénom"
              required
              error={profileForm.formState.errors.firstName?.message}
            >
              <Input {...profileForm.register("firstName")} />
            </Field>

            <Field id="profile-last-name" label="Nom" optional>
              <Input {...profileForm.register("lastName")} />
            </Field>
          </div>

          <Field
            id="profile-email"
            label="Adresse e-mail"
            hint="Sert aussi à la connexion."
            required
            error={profileForm.formState.errors.email?.message}
          >
            <Input type="email" autoComplete="email" {...profileForm.register("email")} />
          </Field>

          <div className="flex justify-end">
            <Button
              type="submit"
              isLoading={profileForm.formState.isSubmitting || profileMutation.isPending}
            >
              <UserRound aria-hidden />
              Enregistrer les modifications
            </Button>
          </div>
        </form>
      </AdminPanel>

      <AdminPanel
        title="Mot de passe"
        description="Un mot de passe changé déconnecte immédiatement vos autres sessions actives."
      >
        <form
          onSubmit={passwordForm.handleSubmit((values) =>
            passwordMutation.mutate(values),
          )}
          className="space-y-5"
        >
          <FormError message={passwordError ?? undefined} />

          <Field
            id="password-current"
            label="Mot de passe actuel"
            required
            error={passwordForm.formState.errors.currentPassword?.message}
          >
            <Input
              type="password"
              autoComplete="current-password"
              {...passwordForm.register("currentPassword")}
            />
          </Field>

          <div className="grid gap-5 md:grid-cols-2">
            <Field
              id="password-new"
              label="Nouveau mot de passe"
              hint="8 caractères minimum, avec majuscule, minuscule et chiffre."
              required
              error={passwordForm.formState.errors.newPassword?.message}
            >
              <Input
                type="password"
                autoComplete="new-password"
                {...passwordForm.register("newPassword")}
              />
            </Field>

            <Field
              id="password-confirm"
              label="Confirmer le nouveau mot de passe"
              required
              error={passwordForm.formState.errors.newPasswordConfirmation?.message}
            >
              <Input
                type="password"
                autoComplete="new-password"
                {...passwordForm.register("newPasswordConfirmation")}
              />
            </Field>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              isLoading={
                passwordForm.formState.isSubmitting || passwordMutation.isPending
              }
            >
              <KeyRound aria-hidden />
              Changer le mot de passe
            </Button>
          </div>
        </form>
      </AdminPanel>

      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <ShieldCheck aria-hidden className="size-3.5" />
        Votre mot de passe n’est jamais visible ni stocké en clair.
      </p>
    </div>
  );
}

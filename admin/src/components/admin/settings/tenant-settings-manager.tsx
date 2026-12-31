"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Check, Copy, ExternalLink, Globe, ImagePlus, Link2, Pencil } from "lucide-react";
import { toast } from "sonner";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { Button } from "@gebook/shared/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gebook/shared/ui/dialog";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import { RichText } from "@gebook/shared/ui/rich-text";
import { RichTextEditor } from "@/src/components/ui/rich-text-editor";
import { AdminApiError } from "@/src/lib/api/admin-api";
import { resolveAssetUrl } from "@gebook/shared/utils/assets";
import { cn } from "@gebook/shared/utils/utils";
import { tenantCompleteness } from "./tenant-completeness";
import {
  EMPTY_TENANT_SETTINGS,
  type TenantSettingsFormValues,
  tenantSettingsSchema,
  toTenantSettingsFormValues,
} from "./tenant-settings.schema";
import { useTenantSettings } from "./use-tenant-settings";

/**
 * Paramètres et image de marque de l'espace actif (brief §7).
 *
 * Contrairement aux autres modules (catégories, auteurs…), il n'y a ici
 * qu'un seul enregistrement à éditer, jamais de liste : la modale sert donc
 * uniquement aux champs de texte (nom, description, site, réseaux), pas à
 * « créer »/« modifier une ligne parmi d'autres ». Le logo et la couverture
 * restent des contrôles toujours visibles hors modale — un clic déclenche l'envoi immédiat.
 */
export function TenantSettingsManager() {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const { profileQuery, updateMutation, logoMutation, coverMutation } = useTenantSettings(
    {
      onUpdated: () => {
        setServerError(null);
        setIsFormOpen(false);
      },
      onServerError: setServerError,
    },
  );
  const { data: profile, isLoading, isError, error, refetch } = profileQuery;

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TenantSettingsFormValues>({
    resolver: zodResolver(tenantSettingsSchema),
    defaultValues: profile ? toTenantSettingsFormValues(profile) : EMPTY_TENANT_SETTINGS,
  });

  const copyStorefrontLink = async (slug: string): Promise<void> => {
    const url = `${window.location.origin}/publishers/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Lien copié.", { description: url });
    } catch {
      toast.error(
        "Impossible de copier le lien. Copiez-le manuellement depuis la barre d’adresse.",
      );
    }
  };

  const startEdit = (): void => {
    if (!profile) return;
    setServerError(null);
    reset(toTenantSettingsFormValues(profile));
    setIsFormOpen(true);
  };

  const socialCount = profile
    ? Object.values(profile.socialLinks ?? {}).filter((value) => value?.trim()).length
    : 0;
  const completeness = profile ? tenantCompleteness(profile) : null;

  if (isLoading) {
    return (
      <AdminPanel>
        <p className="text-muted-foreground text-sm">Chargement…</p>
      </AdminPanel>
    );
  }

  if (isError || !profile) {
    // Le cas le plus courant ici n'est pas une panne réseau mais un
    // platform_admin qui n'a simplement pas sélectionné d'espace actif — le
    // backend le dit explicitement (`AdminApiError.message`), donc autant
    // l'afficher plutôt qu'un message générique qui donne l'impression d'une
    // page cassée ou vide.
    const message =
      error instanceof AdminApiError
        ? error.message
        : "Les paramètres n’ont pas pu être chargés.";
    return (
      <AdminPanel>
        <p className="text-destructive text-sm">
          {message}{" "}
          <button
            type="button"
            onClick={() => void refetch()}
            className="cursor-pointer font-semibold underline"
          >
            Réessayer
          </button>
        </p>
      </AdminPanel>
    );
  }

  return (
    <div className="space-y-6">
      {completeness && completeness.done < completeness.total && (
        <AdminPanel
          title="Compléter votre fiche publique"
          description={`${completeness.done} élément${completeness.done > 1 ? "s" : ""} sur ${completeness.total}. Tout est facultatif.`}
        >
          {/*
           * Le panneau disparaît une fois tout renseigné : une liste de cinq
           * coches vertes en haut d'une page qu'on revient éditer n'apprend
           * plus rien et repousse le contenu réel vers le bas.
           */}
          <div
            className="bg-paper-200 mb-5 h-1.5 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuenow={completeness.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Complétude de la fiche publique"
          >
            <div
              className="bg-primary h-full rounded-full transition-[width] duration-[var(--duration-slow)]"
              style={{ width: `${completeness.percent}%` }}
            />
          </div>

          <ul className="space-y-2.5">
            {completeness.items.map((item) => (
              <li key={item.label} className="flex items-start gap-2.5">
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full",
                    item.done
                      ? "bg-primary text-primary-foreground"
                      : "border-border-strong border",
                  )}
                >
                  {item.done && <Check className="size-3" strokeWidth={3} />}
                </span>
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-sm",
                      item.done
                        ? "text-muted-foreground line-through"
                        : "text-secondary font-medium",
                    )}
                  >
                    {item.label}
                    <span className="sr-only">
                      {item.done ? " — fait" : " — à faire"}
                    </span>
                  </p>
                  {/* La raison ne s'affiche que tant qu'il reste à faire. */}
                  {!item.done && <p className="type-secondary">{item.why}</p>}
                </div>
              </li>
            ))}
          </ul>
        </AdminPanel>
      )}

      <AdminPanel
        title="Images de marque"
        description="Utilisées sur la fiche publique de l’espace."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          {/*
           * `flex-wrap` : l'aperçu (7 rem) et le bouton « Changer la
           * couverture », qui ne se coupe pas, demandent ensemble 319 px.
           * Le panneau n'en offre que 309 à 390 px de large, et la rangée
           * débordait. Le libellé passe donc sous l'aperçu quand il le faut.
           */}
          <div className="flex flex-wrap items-center gap-4">
            {profile.logoPath ? (
              // eslint-disable-next-line @next/next/no-img-element -- aperçu d'administration, pas d'optimisation nécessaire
              <img
                src={resolveAssetUrl(profile.logoPath)!}
                alt=""
                className="ring-border bg-paper-100 size-16 rounded-cover object-contain ring-1"
              />
            ) : (
              <span
                aria-hidden
                className="bg-paper-200 text-ink-600 grid size-16 place-items-center rounded-cover text-xs"
              >
                Aucun
              </span>
            )}
            <div>
              <p className="text-secondary text-sm font-semibold">Logo</p>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) logoMutation.mutate(file);
                  event.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                isLoading={logoMutation.isPending}
                onClick={() => logoInputRef.current?.click()}
              >
                {!logoMutation.isPending && <ImagePlus aria-hidden />}
                {profile.logoPath ? "Changer le logo" : "Ajouter un logo"}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {profile.coverPath ? (
              // eslint-disable-next-line @next/next/no-img-element -- aperçu d'administration, pas d'optimisation nécessaire
              <img
                src={resolveAssetUrl(profile.coverPath)!}
                alt=""
                className="ring-border bg-paper-100 h-16 w-28 rounded-cover object-cover ring-1"
              />
            ) : (
              <span
                aria-hidden
                className="bg-paper-200 text-ink-600 grid h-16 w-28 place-items-center rounded-cover text-xs"
              >
                Aucune
              </span>
            )}
            <div>
              <p className="text-secondary text-sm font-semibold">Couverture</p>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) coverMutation.mutate(file);
                  event.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                isLoading={coverMutation.isPending}
                onClick={() => coverInputRef.current?.click()}
              >
                {!coverMutation.isPending && <ImagePlus aria-hidden />}
                {profile.coverPath ? "Changer la couverture" : "Ajouter une couverture"}
              </Button>
            </div>
          </div>
        </div>
      </AdminPanel>

      <AdminPanel
        title="Profil de l’espace"
        description="Visible sur la fiche publique et dans les échanges avec les lecteurs."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={`/publishers/${profile.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden />
                Voir ma boutique
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copyStorefrontLink(profile.slug)}
            >
              <Copy aria-hidden />
              Copier le lien
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={startEdit}>
              <Pencil aria-hidden />
              Modifier
            </Button>
          </div>
        }
      >
        <dl className="grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="type-overline text-muted-foreground">Nom</dt>
            <dd className="text-secondary mt-1 text-sm font-medium">{profile.name}</dd>
          </div>
          {/*
           * L'adresse publique n'apparaissait nulle part, alors que c'est elle
           * qu'on communique aux lecteurs — et le slug n'étant pas modifiable
           * depuis ce formulaire, rien ne la laissait deviner.
           */}
          <div>
            <dt className="type-overline text-muted-foreground">Adresse publique</dt>
            <dd className="mt-1 text-sm">
              <a
                href={`/publishers/${profile.slug}`}
                target="_blank"
                rel="noreferrer"
                className="text-primary inline-flex items-start gap-1.5 break-all hover:underline"
              >
                <Link2 aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                /publishers/{profile.slug}
              </a>
            </dd>
          </div>
          <div>
            <dt className="type-overline text-muted-foreground">Site web</dt>
            <dd className="mt-1 text-sm">
              {profile.website ? (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary inline-flex items-start gap-1.5 break-all hover:underline"
                >
                  <Globe aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  {profile.website}
                </a>
              ) : (
                <span className="text-muted-foreground">Non renseigné</span>
              )}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="type-overline text-muted-foreground">Description</dt>
            <dd className="text-secondary mt-1 text-sm text-pretty">
              {profile.description ? (
                <RichText html={profile.description} className="text-sm" />
              ) : (
                <span className="text-muted-foreground">Non renseignée</span>
              )}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="type-overline text-muted-foreground">Réseaux sociaux</dt>
            <dd className="mt-1.5 flex flex-wrap gap-3">
              {profile.socialLinks?.facebook && (
                <SocialLink href={profile.socialLinks.facebook} label="Facebook" />
              )}
              {profile.socialLinks?.instagram && (
                <SocialLink href={profile.socialLinks.instagram} label="Instagram" />
              )}
              {profile.socialLinks?.x && (
                <SocialLink href={profile.socialLinks.x} label="X" />
              )}
              {profile.socialLinks?.youtube && (
                <SocialLink href={profile.socialLinks.youtube} label="YouTube" />
              )}
              {socialCount === 0 && (
                <span className="text-muted-foreground text-sm">Aucun</span>
              )}
            </dd>
          </div>
        </dl>
      </AdminPanel>

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setServerError(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier le profil de l’espace</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit((values) => updateMutation.mutate(values))}>
            <DialogBody className="space-y-5">
              <FormError message={serverError ?? undefined} />

              <Field id="tenant-name" label="Nom" required error={errors.name?.message}>
                <Input {...register("name")} />
              </Field>

              <Controller
                control={control}
                name="description"
                render={({ field }) => (
                  <Field id="tenant-description" label="Description" optional>
                    <RichTextEditor
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Présentez votre espace…"
                    />
                  </Field>
                )}
              />

              <Field
                id="tenant-website"
                label="Site web"
                optional
                error={errors.website?.message}
              >
                <Input type="url" placeholder="https://…" {...register("website")} />
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  id="tenant-social-facebook"
                  label="Facebook"
                  optional
                  error={errors.socialLinks?.facebook?.message}
                >
                  <Input
                    type="url"
                    placeholder="https://…"
                    {...register("socialLinks.facebook")}
                  />
                </Field>
                <Field
                  id="tenant-social-instagram"
                  label="Instagram"
                  optional
                  error={errors.socialLinks?.instagram?.message}
                >
                  <Input
                    type="url"
                    placeholder="https://…"
                    {...register("socialLinks.instagram")}
                  />
                </Field>
                <Field
                  id="tenant-social-x"
                  label="X (Twitter)"
                  optional
                  error={errors.socialLinks?.x?.message}
                >
                  <Input
                    type="url"
                    placeholder="https://…"
                    {...register("socialLinks.x")}
                  />
                </Field>
                <Field
                  id="tenant-social-youtube"
                  label="YouTube"
                  optional
                  error={errors.socialLinks?.youtube?.message}
                >
                  <Input
                    type="url"
                    placeholder="https://…"
                    {...register("socialLinks.youtube")}
                  />
                </Field>
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsFormOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" isLoading={isSubmitting || updateMutation.isPending}>
                Enregistrer les modifications
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SocialLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="border-border text-secondary hover:border-primary/40 hover:text-primary inline-flex items-center gap-1.5 rounded-field border px-2.5 py-1.5 text-sm transition-colors"
    >
      <Link2 aria-hidden className="size-3.5" />
      {label}
    </a>
  );
}

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRef } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ArrowLeft, BookText, ImagePlus } from "lucide-react";

import { AdminPageHeader, AdminPanel } from "@/src/components/admin/shell/admin-page";
import { LocaleTabs } from "@/src/components/admin/shell/locale-tabs";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { IdCell } from "@/src/components/admin/shell/id-cell";
import { DataRow, DataRowFull, DataTable } from "@gebook/shared/ui/data-table";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input, Select, Textarea } from "@gebook/shared/ui/input";
import { RichTextEditor } from "@/src/components/ui/rich-text-editor";
import { Skeleton } from "@gebook/shared/ui/states";
import { AdminApiError } from "@/src/lib/api/admin-api";
import { resolveAssetUrl } from "@gebook/shared/utils/assets";
import { authorInitials } from "@gebook/shared/domain/catalog-shared";
import { hasAnyValue } from "@gebook/shared/utils/translation-form";
import { WORK_STATUS_LABELS, workStatusTone } from "@gebook/shared/domain/work-status";
import {
  AUTHOR_STATUS_LABELS,
  AUTHOR_STATUS_TONES,
  type AuthorDetailFormValues,
  authorDetailSchema,
  toAuthorDetailFormValues,
} from "./author.schema";
import { useAuthorDetail } from "./use-authors";

/**
 * Fiche détaillée d'un auteur (brief admin), même schéma que `WorkEditor` :
 * la modale de `author-manager.tsx` ne sert plus qu'à la création rapide,
 * l'édition complète — et la liste des œuvres de l'auteur, qu'aucune modale
 * n'a la place d'afficher — vit ici.
 */
export function AuthorDetail({ authorId }: { authorId: string }) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { author, isLoading, works, updateMutation, photoMutation } = useAuthorDetail({
    authorId,
    onUpdated: (updated) => reset(toAuthorDetailFormValues(updated)),
  });

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<AuthorDetailFormValues>({
    resolver: zodResolver(authorDetailSchema),
    values: author ? toAuthorDetailFormValues(author) : undefined,
  });

  const enFields = useWatch({ control, name: "translations.en" });
  const isEnTranslated = hasAnyValue({
    shortBiography: enFields?.shortBiography,
    biography: enFields?.biography,
  });

  if (isLoading || !author) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/auteurs"
        className="text-muted-foreground hover:text-secondary inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Tous les auteurs
      </Link>

      <AdminPageHeader
        title={author.penName}
        description={`/auteurs/${author.slug}`}
        actions={
          <Badge variant={AUTHOR_STATUS_TONES[author.status]}>
            {AUTHOR_STATUS_LABELS[author.status]}
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:items-start">
        <AdminPanel title="Photo">
          <div className="bg-paper-200 ring-ink-900/10 relative aspect-square overflow-hidden rounded-full ring-1">
            {author.photoPath ? (
              // eslint-disable-next-line @next/next/no-img-element -- aperçu d'administration
              <img
                src={resolveAssetUrl(author.photoPath)!}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-ink-600 font-heading grid h-full w-full place-items-center text-2xl">
                {authorInitials(author.penName)}
              </span>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                photoMutation.mutate(file);
              }
              event.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="mt-4 w-full"
            isLoading={photoMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            {!photoMutation.isPending && <ImagePlus aria-hidden />}
            {author.photoPath ? "Remplacer" : "Ajouter"}
          </Button>
        </AdminPanel>

        <AdminPanel title="Informations">
          <form
            onSubmit={handleSubmit((values) => updateMutation.mutate(values))}
            className="space-y-5"
          >
            <FormError
              message={
                updateMutation.isError
                  ? updateMutation.error instanceof AdminApiError
                    ? updateMutation.error.message
                    : "Une erreur est survenue."
                  : undefined
              }
            />

            <div className="grid gap-5 md:grid-cols-2">
              <Field
                id="author-pen-name"
                label="Nom de plume"
                required
                error={errors.penName?.message}
              >
                <Input {...register("penName")} />
              </Field>

              <Field
                id="author-slug"
                label="Adresse (slug)"
                required
                error={errors.slug?.message}
              >
                <Input {...register("slug")} />
              </Field>

              <Field id="author-country" label="Pays" optional>
                <Input {...register("country")} />
              </Field>

              <Field id="author-city" label="Ville" optional>
                <Input {...register("city")} />
              </Field>

              <Field
                id="author-payout-method"
                label="Moyen de reversement"
                optional
                hint="Ex. « Mobile Money », « Virement bancaire »."
              >
                <Input {...register("payoutMethod")} />
              </Field>

              <Field
                id="author-payout-phone"
                label="Téléphone / compte de reversement"
                optional
              >
                <Input {...register("payoutPhone")} />
              </Field>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field id="author-social-facebook" label="Facebook" optional>
                <Input
                  placeholder="https://facebook.com/…"
                  {...register("socialLinks.facebook")}
                />
              </Field>
              <Field id="author-social-instagram" label="Instagram" optional>
                <Input
                  placeholder="https://instagram.com/…"
                  {...register("socialLinks.instagram")}
                />
              </Field>
              <Field id="author-social-x" label="X (Twitter)" optional>
                <Input placeholder="https://x.com/…" {...register("socialLinks.x")} />
              </Field>
              <Field id="author-social-youtube" label="YouTube" optional>
                <Input
                  placeholder="https://youtube.com/…"
                  {...register("socialLinks.youtube")}
                />
              </Field>
            </div>

            <Field
              id="author-status"
              label="Statut"
              hint="Seuls les auteurs actifs apparaissent sur le site public."
            >
              <Select {...register("status")} className="md:w-56">
                <option value="draft">Brouillon</option>
                <option value="active">Actif</option>
                <option value="inactive">Inactif</option>
              </Select>
            </Field>

            <LocaleTabs
              isEnTranslated={isEnTranslated}
              fr={
                <>
                  <Field
                    id="author-short-bio-fr"
                    label="Biographie courte"
                    hint="Affichée dans la liste des auteurs. 500 caractères maximum."
                    optional
                    error={errors.translations?.fr?.shortBiography?.message}
                  >
                    <Textarea rows={2} {...register("translations.fr.shortBiography")} />
                  </Field>

                  <Controller
                    control={control}
                    name="translations.fr.biography"
                    render={({ field }) => (
                      <Field
                        id="author-bio-fr"
                        label="Biographie complète"
                        hint="Affichée sur la fiche de l’auteur."
                        optional
                      >
                        <RichTextEditor
                          value={field.value}
                          onChange={field.onChange}
                          placeholder="Le parcours de l’auteur…"
                        />
                      </Field>
                    )}
                  />
                </>
              }
              en={
                <>
                  <Field
                    id="author-short-bio-en"
                    label="Short biography"
                    hint="Shown in the authors list. 500 characters maximum."
                    optional
                    error={errors.translations?.en?.shortBiography?.message}
                  >
                    <Textarea rows={2} {...register("translations.en.shortBiography")} />
                  </Field>

                  <Controller
                    control={control}
                    name="translations.en.biography"
                    render={({ field }) => (
                      <Field
                        id="author-bio-en"
                        label="Full biography"
                        hint="Shown on the author's page."
                        optional
                      >
                        <RichTextEditor
                          value={field.value}
                          onChange={field.onChange}
                          placeholder="The author's background…"
                        />
                      </Field>
                    )}
                  />
                </>
              }
            />

            <div className="flex flex-wrap items-center gap-4">
              <Button
                type="submit"
                isLoading={isSubmitting || updateMutation.isPending}
                disabled={!isDirty}
              >
                Enregistrer
              </Button>
              {!isDirty && !updateMutation.isPending && (
                <p className="type-caption">Aucune modification à enregistrer.</p>
              )}
            </div>
          </form>
        </AdminPanel>
      </div>

      <AdminPanel
        title="Œuvres de cet auteur"
        description={`${author._count.works} œuvre${author._count.works > 1 ? "s" : ""}.`}
      >
        <DataTable
          caption={`Œuvres de ${author.penName}`}
          className="rounded-none border-0"
          head={
            <>
              <th scope="col">#</th>
              <th scope="col">Titre</th>
              <th scope="col">Statut</th>
              <th scope="col" className="text-right!">
                Action
              </th>
            </>
          }
        >
          {!works || works.data.length === 0 ? (
            <DataRowFull colSpan={4}>Aucune œuvre pour le moment.</DataRowFull>
          ) : (
            works.data.map((work) => (
              <DataRow key={work.id}>
                <td>
                  <IdCell id={work.id} />
                </td>
                <td>
                  <p className="text-secondary font-medium">{work.title}</p>
                  <p className="type-caption">/livres/{work.slug}</p>
                </td>
                <td>
                  <Badge variant={workStatusTone(work.status)}>
                    {WORK_STATUS_LABELS[work.status]}
                  </Badge>
                </td>
                <td className="text-right">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/oeuvres/${work.id}`}>
                      <BookText aria-hidden />
                      Gérer
                    </Link>
                  </Button>
                </td>
              </DataRow>
            ))
          )}
        </DataTable>
      </AdminPanel>
    </div>
  );
}

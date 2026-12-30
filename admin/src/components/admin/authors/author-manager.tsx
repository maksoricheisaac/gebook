"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  BookText,
  CheckCircle2,
  ImageOff,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserSquare2,
} from "lucide-react";

import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import { rangeForPreset } from "@/src/components/admin/shell/date-range-picker";
import { FINANCE_ROLES } from "@/src/components/admin/shell/admin-nav";
import { useTenantAuthorSales } from "@/src/components/admin/settings/use-tenant-sales";
import { useTenant } from "@/src/components/providers/tenant-provider";
import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import { DataTableActionMenu } from "@/src/components/admin/shell/data-table-action-menu";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
import { LocaleTabs } from "@/src/components/admin/shell/locale-tabs";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { IdCell } from "@/src/components/admin/shell/id-cell";
import { DataRow, DataRowFull, DataTable } from "@gebook/shared/ui/data-table";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gebook/shared/ui/dialog";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input, Select, Textarea } from "@gebook/shared/ui/input";
import { RichTextEditor } from "@/src/components/ui/rich-text-editor";
import { RetryRow, TableSkeleton } from "@gebook/shared/ui/states";
import type { AdminAuthor as Author } from "@gebook/shared/domain/api-types";
import { slugify } from "@gebook/shared/utils/slugify";
import { hasAnyValue } from "@gebook/shared/utils/translation-form";
import {
  AUTHOR_STATUS_LABELS,
  AUTHOR_STATUS_TONES,
  type AuthorCreateFormValues,
  authorCreateSchema,
  EMPTY_AUTHOR_CREATE,
} from "./author.schema";
import { useAuthorManager } from "./use-authors";

const EMPTY_AUTHORS: Author[] = [];

export function AuthorManager() {
  const router = useRouter();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Author | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Cf. le commentaire équivalent dans `work-list.tsx` : une recherche qui
  // change doit ramener à la page 1, et les deux états se posent depuis
  // l'événement plutôt que depuis un effet (`react-hooks/set-state-in-effect`).
  function handleSearchChange(value: string): void {
    setSearch(value);
    setPage(1);
  }

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<AuthorCreateFormValues>({
    resolver: zodResolver(authorCreateSchema),
    defaultValues: EMPTY_AUTHOR_CREATE,
  });

  const { listQuery, stats, createMutation, deleteMutation } = useAuthorManager({
    page,
    search,
    onCreated: (authorId) => {
      reset(EMPTY_AUTHOR_CREATE);
      setServerError(null);
      setIsFormOpen(false);
      router.push(`/auteurs/${authorId}`);
    },
    onDeleteReset: () => setToDelete(null),
    onServerError: setServerError,
  });
  const { data, isLoading, isError, refetch } = listQuery;

  const penNameValue = useWatch({ control, name: "penName" });

  useEffect(() => {
    setValue("slug", slugify(penNameValue));
  }, [penNameValue, setValue]);

  const enFields = useWatch({ control, name: "translations.en" });
  const isEnTranslated = hasAnyValue({
    shortBiography: enFields?.shortBiography,
    biography: enFields?.biography,
  });

  const startCreate = (): void => {
    setServerError(null);
    reset(EMPTY_AUTHOR_CREATE);
    setIsFormOpen(true);
  };

  const authors = data?.data ?? EMPTY_AUTHORS;

  /*
   * « Ventes » du document validé : les exemplaires vendus par chaque auteur
   * de l’espace sur l’année en cours (tâche B12b).
   *
   * La colonne n’apparaît que pour un rôle qui a le droit de lire les ventes
   * — ceux de la policy RLS `sale_distributions_select`. Pour les autres, la
   * route répondrait 403 : mieux vaut ne rien promettre qu’afficher une
   * colonne vide.
   */
  const { role } = useTenant();
  const showSales = role !== null && FINANCE_ROLES.includes(role);
  const salesRange = useMemo(() => rangeForPreset("year"), []);
  const { data: sales } = useTenantAuthorSales(salesRange, showSales);
  const salesByAuthor = useMemo(
    () => new Map((sales ?? []).map((row) => [row.authorId, row.unitsSold])),
    [sales],
  );

  return (
    <div className="space-y-6">
      <AdminStatGrid>
        <AdminStatCard
          label="Auteurs"
          value={stats?.total ?? data?.meta.total ?? 0}
          icon={UserSquare2}
        />
        <AdminStatCard label="Actifs" value={stats?.active ?? 0} icon={CheckCircle2} />
        <AdminStatCard label="Sans photo" value={stats?.noPhoto ?? 0} icon={ImageOff} />
        <AdminStatCard
          label="Livres / auteur"
          value={
            stats?.avgWorksPerAuthor != null ? stats.avgWorksPerAuthor.toFixed(1) : "—"
          }
          icon={BookText}
          hint={
            stats
              ? `${stats.totalWorks} œuvre${stats.totalWorks > 1 ? "s" : ""} au total`
              : undefined
          }
        />
      </AdminStatGrid>

      <AdminTablePanel
        title="Auteurs"
        description={data ? `${data.meta.total} au total.` : undefined}
        actions={
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:flex-none">
              <Search
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              />
              <Input
                type="search"
                placeholder="Rechercher…"
                value={search}
                onChange={(event) => handleSearchChange(event.target.value)}
                className="h-9 w-full pl-8 sm:w-48"
                aria-label="Rechercher un auteur"
              />
            </div>
            <Button type="button" size="sm" onClick={startCreate}>
              <Plus aria-hidden />
              Nouvel auteur
            </Button>
          </div>
        }
      >
        {isLoading ? (
          <TableSkeleton rows={4} columns={6} />
        ) : isError ? (
          <RetryRow onRetry={() => void refetch()} label="fiches auteur" />
        ) : (
          <>
            <DataTable
              caption="Auteurs publiés"
              className="rounded-none border-0"
              head={
                <>
                  <th scope="col">#</th>
                  <th scope="col">Nom de plume</th>
                  <th scope="col">Adresse</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Livres</th>
                  {showSales && (
                    <th scope="col" className="text-right!">
                      Ventes
                    </th>
                  )}
                  <th scope="col" className="text-right!">
                    Actions
                  </th>
                </>
              }
            >
              {authors.length === 0 ? (
                <DataRowFull colSpan={showSales ? 7 : 6}>
                  {search
                    ? "Aucun auteur ne correspond à cette recherche."
                    : "Aucun auteur pour le moment."}
                </DataRowFull>
              ) : (
                authors.map((author) => (
                  <DataRow key={author.id}>
                    <td>
                      <IdCell id={author.id} />
                    </td>
                    <td className="text-secondary font-medium">{author.penName}</td>
                    <td className="text-muted-foreground">/auteurs/{author.slug}</td>
                    <td>
                      <Badge variant={AUTHOR_STATUS_TONES[author.status]}>
                        {AUTHOR_STATUS_LABELS[author.status]}
                      </Badge>
                    </td>
                    <td className="tabular-nums">{author._count.works}</td>
                    {showSales && (
                      <td className="tnum text-right">
                        {salesByAuthor.get(author.id) ?? 0}
                      </td>
                    )}
                    <td>
                      <div className="flex justify-end">
                        <DataTableActionMenu
                          triggerLabel={`Actions — ${author.penName}`}
                          actions={[
                            {
                              label: "Gérer",
                              icon: Pencil,
                              href: `/auteurs/${author.id}`,
                            },
                            { type: "separator" },
                            {
                              label: "Supprimer",
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setToDelete(author),
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </DataRow>
                ))
              )}
            </DataTable>
            {data && (
              <AdminPagination
                page={data.meta.page}
                totalPages={data.meta.totalPages}
                perPage={data.meta.perPage}
                total={data.meta.total}
                noun="Auteur"
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </AdminTablePanel>

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) {
            setServerError(null);
            reset(EMPTY_AUTHOR_CREATE);
          }
        }}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Nouvel auteur</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit((values) => createMutation.mutate(values))}>
            <DialogBody className="space-y-5">
              <FormError message={serverError ?? undefined} />
              <p className="text-muted-foreground text-sm">
                Le nom de plume, l’adresse et le statut suffisent pour commencer. La photo
                et la biographie s’ajoutent ensuite sur la fiche de l’auteur.
              </p>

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
                      <Textarea
                        rows={2}
                        {...register("translations.fr.shortBiography")}
                      />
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
                      <Textarea
                        rows={2}
                        {...register("translations.en.shortBiography")}
                      />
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
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsFormOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" isLoading={isSubmitting || createMutation.isPending}>
                <Plus aria-hidden />
                Créer l’auteur
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer cet auteur ?"
        description={
          toDelete
            ? `La fiche de « ${toDelete.penName} » disparaîtra de cette liste et du site public, ses œuvres avec elle. Rien n’est effacé : ni ses œuvres, ni ses ventes, ni son historique — son rétablissement reste possible côté serveur.`
            : ""
        }
        confirmLabel="Supprimer l’auteur"
        isPending={deleteMutation.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
    </div>
  );
}

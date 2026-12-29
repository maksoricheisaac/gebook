"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  BookText,
  CheckCircle2,
  Eye,
  FolderTree,
  Pencil,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";

import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import { DataTableActionMenu } from "@/src/components/admin/shell/data-table-action-menu";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
import { IdCell } from "@/src/components/admin/shell/id-cell";
import { LocaleTabs } from "@/src/components/admin/shell/locale-tabs";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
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
import { Input } from "@gebook/shared/ui/input";
import { RichTextEditor } from "@/src/components/ui/rich-text-editor";
import { RetryRow, TableSkeleton } from "@gebook/shared/ui/states";
import type { AdminCategory as Category } from "@gebook/shared/domain/api-types";
import { slugify } from "@gebook/shared/utils/slugify";
import { hasAnyValue } from "@gebook/shared/utils/translation-form";
import {
  type CategoryFormValues,
  categorySchema,
  EMPTY_CATEGORY_FORM,
  toCategoryFormValues,
} from "./category.schema";
import { useCategories } from "./use-categories";

const EMPTY_CATEGORIES: Category[] = [];

export function CategoryManager() {
  const [editing, setEditing] = useState<Category | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Cf. `work-list.tsx` : une recherche qui change doit ramener à la page 1,
  // et les deux états se posent depuis l'événement plutôt que depuis un effet
  // (`react-hooks/set-state-in-effect`).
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
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: EMPTY_CATEGORY_FORM,
  });

  const { listQuery, stats, createMutation, updateMutation, deleteMutation } =
    useCategories({
      page,
      search,
      onSaved: () => {
        setEditing(null);
        reset(EMPTY_CATEGORY_FORM);
        setServerError(null);
        setIsFormOpen(false);
      },
      onDeleteReset: (clearServerError) => {
        setToDelete(null);
        if (clearServerError) {
          setServerError(null);
        }
      },
      onServerError: setServerError,
    });
  const { data, isLoading, isError, refetch } = listQuery;

  const nameValue = useWatch({ control, name: "translations.fr.name" });

  useEffect(() => {
    // Le slug se propose depuis le nom, uniquement à la création : modifier le
    // nom d'une catégorie existante ne doit pas déplacer son URL sous les pieds
    // de qui l'a déjà partagée.
    if (!editing) {
      setValue("slug", slugify(nameValue ?? ""));
    }
  }, [nameValue, editing, setValue]);

  const enFields = useWatch({ control, name: "translations.en" });
  const isEnTranslated = hasAnyValue({
    name: enFields?.name,
    description: enFields?.description,
  });

  const startCreate = (): void => {
    setEditing(null);
    setServerError(null);
    reset(EMPTY_CATEGORY_FORM);
    setIsFormOpen(true);
  };

  const startEdit = (category: Category): void => {
    setEditing(category);
    setServerError(null);
    reset(toCategoryFormValues(category));
    setIsFormOpen(true);
  };

  const categories = data?.data ?? EMPTY_CATEGORIES;

  return (
    <div className="space-y-6">
      <AdminStatGrid>
        <AdminStatCard
          label="Catégories"
          value={stats?.total ?? data?.meta.total ?? 0}
          icon={FolderTree}
        />
        <AdminStatCard label="Actives" value={stats?.active ?? 0} icon={CheckCircle2} />
        <AdminStatCard label="Inactives" value={stats?.inactive ?? 0} icon={XCircle} />
        <AdminStatCard
          label="Livres / catégorie"
          value={
            stats?.avgWorksPerCategory != null
              ? stats.avgWorksPerCategory.toFixed(1)
              : "—"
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
        title="Catégories"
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
                aria-label="Rechercher une catégorie"
              />
            </div>
            <Button type="button" size="sm" onClick={startCreate}>
              <Plus aria-hidden />
              Nouvelle catégorie
            </Button>
          </div>
        }
      >
        {isLoading ? (
          <TableSkeleton rows={4} columns={6} />
        ) : isError ? (
          <RetryRow onRetry={() => void refetch()} label="catégories" />
        ) : (
          <>
            <DataTable
              caption="Catégories du catalogue"
              className="rounded-none border-0"
              head={
                <>
                  <th scope="col">#</th>
                  <th scope="col">Nom</th>
                  <th scope="col">Adresse</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Livres</th>
                  <th scope="col" className="text-right!">
                    Actions
                  </th>
                </>
              }
            >
              {categories.length === 0 ? (
                <DataRowFull colSpan={6}>
                  {search
                    ? "Aucune catégorie ne correspond à cette recherche."
                    : "Aucune catégorie pour le moment."}
                </DataRowFull>
              ) : (
                categories.map((category) => (
                  <DataRow key={category.id}>
                    <td>
                      <IdCell id={category.id} />
                    </td>
                    <td className="text-secondary font-medium">{category.name}</td>
                    <td className="text-muted-foreground">/{category.slug}</td>
                    <td>
                      <Badge
                        variant={category.status === "active" ? "success" : "neutral"}
                      >
                        {category.status === "active" ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="tabular-nums">{category._count.works}</td>
                    <td>
                      <div className="flex justify-end">
                        <DataTableActionMenu
                          triggerLabel={`Actions — ${category.name}`}
                          actions={[
                            {
                              label: "Voir",
                              icon: Eye,
                              href: `/categories/${category.id}`,
                            },
                            {
                              label: "Modifier",
                              icon: Pencil,
                              onSelect: () => startEdit(category),
                            },
                            { type: "separator" },
                            {
                              label: "Supprimer",
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setToDelete(category),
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
                noun="Catégorie"
                feminine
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
            setEditing(null);
            setServerError(null);
            reset(EMPTY_CATEGORY_FORM);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? `Modifier « ${editing.name} »` : "Nouvelle catégorie"}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={handleSubmit((values) =>
              editing
                ? updateMutation.mutate({ ...values, id: editing.id })
                : createMutation.mutate(values),
            )}
          >
            <DialogBody className="space-y-5">
              <FormError message={serverError ?? undefined} />

              <Field
                id="category-slug"
                label="Adresse (slug)"
                required
                error={errors.slug?.message}
              >
                <Input {...register("slug")} />
              </Field>

              <LocaleTabs
                isEnTranslated={isEnTranslated}
                fr={
                  <>
                    <Field
                      id="category-name-fr"
                      label="Nom"
                      required
                      error={errors.translations?.fr?.name?.message}
                    >
                      <Input {...register("translations.fr.name")} />
                    </Field>

                    <Controller
                      control={control}
                      name="translations.fr.description"
                      render={({ field }) => (
                        <Field
                          id="category-description-fr"
                          label="Description"
                          hint="Affichée en tête du catalogue filtré sur ce domaine."
                          optional
                        >
                          <RichTextEditor
                            value={field.value}
                            onChange={field.onChange}
                            placeholder="Ce que rassemble ce domaine…"
                          />
                        </Field>
                      )}
                    />
                  </>
                }
                en={
                  <>
                    <Field
                      id="category-name-en"
                      label="Name"
                      optional={!isEnTranslated}
                      error={errors.translations?.en?.name?.message}
                    >
                      <Input {...register("translations.en.name")} />
                    </Field>

                    <Controller
                      control={control}
                      name="translations.en.description"
                      render={({ field }) => (
                        <Field
                          id="category-description-en"
                          label="Description"
                          hint="Shown at the top of the catalogue filtered on this category."
                          optional
                        >
                          <RichTextEditor
                            value={field.value}
                            onChange={field.onChange}
                            placeholder="What this category covers…"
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
              <Button
                type="submit"
                isLoading={
                  isSubmitting || createMutation.isPending || updateMutation.isPending
                }
              >
                {!editing && <Plus aria-hidden />}
                {editing ? "Enregistrer les modifications" : "Créer la catégorie"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer cette catégorie ?"
        description={
          toDelete
            ? `« ${toDelete.name} » disparaîtra des filtres du catalogue. Les œuvres qui y sont rattachées ne seront pas supprimées.`
            : ""
        }
        confirmLabel="Supprimer la catégorie"
        isPending={deleteMutation.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
    </div>
  );
}

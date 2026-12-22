"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  BookOpenCheck,
  BookText,
  CheckCircle2,
  Eye,
  FileEdit,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import { DataTableActionMenu } from "@/src/components/admin/shell/data-table-action-menu";
import { BookPreview } from "@/src/components/preview/book-preview";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { IdCell } from "@/src/components/admin/shell/id-cell";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { DataRow, DataRowFull, DataTable } from "@/src/components/ui/data-table";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Field, FormError } from "@/src/components/ui/field";
import { Input, Select } from "@/src/components/ui/input";
import { RetryRow, TableSkeleton } from "@/src/components/ui/states";
import { formatDate } from "@gebook/shared/utils/format";
import { slugify } from "@gebook/shared/utils/slugify";
import { WORK_STATUS_LABELS, workStatusTone } from "@gebook/shared/domain/work-status";
import {
  EMPTY_WORK_CREATE,
  type WorkCreateFormValues,
  workCreateSchema,
  type WorkListItem,
} from "./work-create.schema";
import { useWorkList } from "./use-work-list";

/**
 * Liste des œuvres et création rapide.
 *
 * Le formulaire de création — réduit à trois champs, titre/slug/auteur, puis
 * l'éditeur complet prend le relais — vit désormais dans une modale plutôt
 * que directement sur la page (cohérence avec les autres modules du
 * back-office). La pagination et la recherche passent par le serveur
 * (`AdminListQuery`, déjà supporté par l'API).
 */
export function WorkList() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<WorkListItem | null>(null);
  const [toView, setToView] = useState<WorkListItem | null>(null);
  const [toPreview, setToPreview] = useState<string | null>(null);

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
  } = useForm<WorkCreateFormValues>({
    resolver: zodResolver(workCreateSchema),
    defaultValues: EMPTY_WORK_CREATE,
  });

  const { worksQuery, stats, authors, categories, createMutation, deleteMutation } =
    useWorkList({
      page,
      search,
      onCreated: (workId) => {
        setIsFormOpen(false);
        reset(EMPTY_WORK_CREATE);
        router.push(`/admin/oeuvres/${workId}`);
      },
      onDeleteReset: () => setToDelete(null),
      onServerError: setServerError,
    });
  const { data: works, isLoading, isError, refetch } = worksQuery;

  const titleValue = useWatch({ control, name: "title" });

  useEffect(() => {
    setValue("slug", slugify(titleValue));
  }, [titleValue, setValue]);

  const startCreate = (): void => {
    setServerError(null);
    reset(EMPTY_WORK_CREATE);
    setIsFormOpen(true);
  };

  const items = works?.data ?? [];

  return (
    <div className="space-y-6">
      <AdminStatGrid>
        <AdminStatCard
          label="Œuvres"
          value={stats?.total ?? works?.meta.total ?? 0}
          icon={BookText}
        />
        <AdminStatCard
          label="Publiées"
          value={stats?.published ?? 0}
          icon={CheckCircle2}
        />
        <AdminStatCard label="À relire" value={stats?.submitted ?? 0} icon={FileEdit} />
        <AdminStatCard label="Brouillons" value={stats?.draft ?? 0} icon={FileEdit} />
      </AdminStatGrid>

      <AdminTablePanel
        title="Toutes les œuvres"
        description={
          works ? `${works.meta.total} au total, tous statuts confondus.` : undefined
        }
        actions={
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:flex-none">
              <Search
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              />
              <Input
                type="search"
                placeholder="Rechercher un titre…"
                value={search}
                onChange={(event) => handleSearchChange(event.target.value)}
                className="h-9 w-full pl-8 sm:w-56"
                aria-label="Rechercher une œuvre"
              />
            </div>
            <Button type="button" size="sm" onClick={startCreate}>
              <Plus aria-hidden />
              Nouvelle œuvre
            </Button>
          </div>
        }
      >
        {isLoading ? (
          <TableSkeleton rows={5} columns={4} />
        ) : isError ? (
          <RetryRow onRetry={() => void refetch()} label="œuvres" />
        ) : (
          <>
            <DataTable
              caption="Œuvres du catalogue"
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
              {items.length === 0 ? (
                <DataRowFull colSpan={4}>
                  {search
                    ? "Aucune œuvre ne correspond à cette recherche."
                    : "Aucune œuvre pour le moment. Créez la première avec le bouton ci-dessus."}
                </DataRowFull>
              ) : (
                items.map((work) => (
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
                      <div className="flex justify-end">
                        <DataTableActionMenu
                          triggerLabel={`Actions — ${work.title}`}
                          actions={[
                            {
                              label: "Consulter",
                              icon: Eye,
                              onSelect: () => setToView(work),
                            },
                            {
                              label: "Prévisualiser",
                              icon: BookOpenCheck,
                              onSelect: () => setToPreview(work.slug),
                            },
                            {
                              label: "Gérer",
                              icon: Pencil,
                              href: `/admin/oeuvres/${work.id}`,
                            },
                            { type: "separator" },
                            {
                              label: "Supprimer",
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setToDelete(work),
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </DataRow>
                ))
              )}
            </DataTable>
            {works && (
              <AdminPagination
                page={works.meta.page}
                totalPages={works.meta.totalPages}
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
            reset(EMPTY_WORK_CREATE);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvelle œuvre</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit((values) => createMutation.mutate(values))}>
            <DialogBody className="space-y-5">
              <FormError message={serverError ?? undefined} />
              <p className="text-muted-foreground text-sm">
                Le titre, l’adresse et l’auteur suffisent pour commencer. Le reste s’édite
                ensuite.
              </p>

              <Field id="work-title" label="Titre" required error={errors.title?.message}>
                <Input {...register("title")} autoFocus />
              </Field>

              <Field
                id="work-slug"
                label="Adresse (slug)"
                hint="Proposée depuis le titre."
                required
                error={errors.slug?.message}
              >
                <Input {...register("slug")} />
              </Field>

              <Field
                id="work-author"
                label="Auteur"
                required
                error={errors.authorId?.message}
              >
                <Select {...register("authorId")}>
                  <option value="">Choisir un auteur</option>
                  {authors?.data.map((author) => (
                    <option key={author.id} value={author.id}>
                      {author.penName}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field id="work-category" label="Domaine" optional>
                <Select {...register("categoryId")}>
                  <option value="">Aucun</option>
                  {categories?.data.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsFormOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" isLoading={isSubmitting || createMutation.isPending}>
                <Plus aria-hidden />
                Créer et continuer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={toView !== null} onOpenChange={(open) => !open && setToView(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{toView?.title}</DialogTitle>
          </DialogHeader>
          {toView && (
            <DialogBody className="space-y-5">
              <dl className="grid gap-4 sm:grid-cols-2">
                <InfoRow label="Auteur">
                  {authors?.data.find((author) => author.id === toView.authorId)
                    ?.penName ?? "—"}
                </InfoRow>
                <InfoRow label="Domaine">
                  {categories?.data.find((category) => category.id === toView.categoryId)
                    ?.name ?? "Aucun"}
                </InfoRow>
                <InfoRow label="Statut">
                  <Badge variant={workStatusTone(toView.status)}>
                    {WORK_STATUS_LABELS[toView.status]}
                  </Badge>
                </InfoRow>
                <InfoRow label="Date de publication">
                  {toView.publishedAt ? formatDate(toView.publishedAt) : "Non publiée"}
                </InfoRow>
                <InfoRow label="Nombre de pages">
                  {toView.pageCount ?? "Non précisé"}
                </InfoRow>
                <InfoRow label="Adresse">/livres/{toView.slug}</InfoRow>
              </dl>
            </DialogBody>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setToView(null)}>
              Fermer
            </Button>
            {toView && (
              <Button asChild>
                <Link href={`/admin/oeuvres/${toView.id}`}>Gérer cette œuvre</Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {toPreview && (
        <BookPreview
          slug={toPreview}
          open={toPreview !== null}
          onOpenChange={(open) => !open && setToPreview(null)}
        />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer cette œuvre ?"
        description={
          toDelete
            ? `« ${toDelete.title} » sera retirée du catalogue et invisible partout, y compris pour vos lecteurs. Les commandes déjà passées restent intactes — l’œuvre n’est pas définitivement effacée.`
            : ""
        }
        confirmLabel="Supprimer l’œuvre"
        isPending={deleteMutation.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="type-caption">{label}</dt>
      <dd className="text-secondary mt-1 text-sm font-medium">{children}</dd>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpenCheck, Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import { AdminTablePanel } from "@/src/components/admin/shell/admin-page";
import { DataTableActionMenu } from "@/src/components/admin/shell/data-table-action-menu";
import { BookPreview } from "@/src/components/preview/book-preview";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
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
import { Input } from "@gebook/shared/ui/input";
import { RetryRow, TableSkeleton } from "@gebook/shared/ui/states";
import { formatDate } from "@gebook/shared/utils/format";
import { cn } from "@gebook/shared/utils/utils";
import {
  WORK_STATUS_LABELS,
  workStatusTone,
  type WorkStatus,
} from "@gebook/shared/domain/work-status";
import { type WorkListItem } from "./work-create.schema";
import { useWorkList } from "./use-work-list";

/**
 * Les quatre onglets du document validé.
 *
 * « En relecture » compte les œuvres `submitted` : c'est ce que
 * `/works/stats` sait compter, et ce que l'auteur vient de faire en
 * soumettant. Les états intermédiaires du circuit éditorial
 * (`under_review`, `approved`) ne sont pas des onglets du document et
 * n'ont pas de compteur — les inventer donnerait un total faux.
 */
const STATUS_TABS: {
  label: string;
  status: WorkStatus | null;
  count: (stats?: {
    total: number;
    published: number;
    submitted: number;
    draft: number;
  }) => number | null;
}[] = [
  { label: "Toutes", status: null, count: (stats) => stats?.total ?? null },
  { label: "Publiées", status: "published", count: (stats) => stats?.published ?? null },
  {
    label: "En relecture",
    status: "submitted",
    count: (stats) => stats?.submitted ?? null,
  },
  { label: "Brouillons", status: "draft", count: (stats) => stats?.draft ?? null },
];

/**
 * Liste des œuvres et création rapide.
 *
 * Le formulaire de création — réduit à trois champs, titre/slug/auteur, puis
 * l'éditeur complet prend le relais — vit désormais dans une modale plutôt
 * que directement sur la page (cohérence avec les autres modules du
 * back-office). La pagination et la recherche passent par le serveur
 * (`AdminListQuery`, déjà supporté par l'API).
 */
export function WorkList({
  initialStatus = null,
}: {
  initialStatus?: WorkStatus | null;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<WorkStatus | null>(initialStatus);
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<WorkListItem | null>(null);
  const [toView, setToView] = useState<WorkListItem | null>(null);
  const [toPreview, setToPreview] = useState<string | null>(null);

  function handleSearchChange(value: string): void {
    setSearch(value);
    setPage(1);
  }

  function handleStatusChange(value: WorkStatus | null): void {
    setStatus(value);
    // Changer d'onglet sans revenir en page 1 laisserait une liste vide dès
    // que le nouvel onglet compte moins de pages que l'ancien.
    setPage(1);
  }

  const { worksQuery, stats, authors, categories, deleteMutation } = useWorkList({
    page,
    search,
    status,
    onDeleteReset: () => setToDelete(null),
  });
  const { data: works, isLoading, isError, refetch } = worksQuery;

  const items = works?.data ?? [];

  /*
   * Le document montre une colonne « Auteur ». `WorkListItem` ne porte que
   * `authorId` ; la liste des auteurs de l'espace est déjà chargée pour le
   * formulaire de création, et sert ici de table de correspondance plutôt que
   * d'ajouter une requête par ligne.
   */
  const authorName = (authorId: string): string =>
    authors?.data.find((author) => author.id === authorId)?.penName ?? "—";

  return (
    <div className="space-y-6">
      {/*
       * Onglets « Toutes / Publiées / En relecture / Brouillons » du document
       * validé. Les compteurs viennent de `/works/stats` (tout le catalogue),
       * le filtrage du paramètre `status` de `/admin/works` (tâche B12) : un
       * onglet qui ne trierait que la page affichée mentirait dès la deuxième.
       */}
      <div
        className="flex flex-wrap gap-2"
        role="tablist"
        aria-label="Filtrer par statut"
      >
        {STATUS_TABS.map((tab) => {
          const count = tab.count(stats);
          const isActive = status === tab.status;

          return (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleStatusChange(tab.status)}
              className={cn(
                "rounded-control border px-3 py-1.5 text-sm transition-colors duration-[--duration-fast]",
                isActive
                  ? "border-secondary bg-secondary text-secondary-foreground"
                  : "border-border text-muted-foreground hover:bg-muted cursor-pointer",
              )}
            >
              {tab.label}
              {count !== null && <span className="tnum"> ({count})</span>}
            </button>
          );
        })}
      </div>

      <AdminTablePanel
        title={STATUS_TABS.find((tab) => tab.status === status)?.label ?? "Œuvres"}
        description={
          works
            ? `${works.meta.total} œuvre${works.meta.total > 1 ? "s" : ""}${status ? "" : ", tous statuts confondus"}.`
            : undefined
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
            <Button asChild size="sm">
              <Link href="/oeuvres/nouvelle">
                <Plus aria-hidden />
                Nouvelle œuvre
              </Link>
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
                  <th scope="col">Œuvre</th>
                  <th scope="col">Auteur</th>
                  <th scope="col">Statut</th>
                  <th scope="col" className="text-right!">
                    Action
                  </th>
                </>
              }
            >
              {items.length === 0 ? (
                <DataRowFull colSpan={5}>
                  {search
                    ? "Aucune œuvre ne correspond à cette recherche."
                    : status
                      ? "Aucune œuvre dans cet état."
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
                      <p className="text-muted-foreground text-sm">
                        {authorName(work.authorId)}
                      </p>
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
                              href: `/oeuvres/${work.id}`,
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
                perPage={works.meta.perPage}
                total={works.meta.total}
                noun="Œuvre"
                feminine
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </AdminTablePanel>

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
                <Link href={`/oeuvres/${toView.id}`}>Gérer cette œuvre</Link>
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

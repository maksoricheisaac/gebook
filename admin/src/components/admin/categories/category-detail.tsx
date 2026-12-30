"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, BookText } from "lucide-react";

import { AdminPageHeader, AdminPanel } from "@/src/components/admin/shell/admin-page";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { IdCell } from "@/src/components/admin/shell/id-cell";
import { DataRow, DataRowFull, DataTable } from "@gebook/shared/ui/data-table";
import { RichText } from "@gebook/shared/ui/rich-text";
import { Skeleton } from "@gebook/shared/ui/states";
import { adminFetch } from "@/src/lib/api/admin-api";
import type {
  AuthorOption,
  AdminCategory as Category,
  Paginated,
} from "@gebook/shared/domain/api-types";
import {
  WORK_STATUS_LABELS,
  workStatusTone,
  type WorkStatus,
} from "@gebook/shared/domain/work-status";

interface CategoryWork {
  id: string;
  title: string;
  slug: string;
  status: WorkStatus;
  authorId: string;
  publishedAt: string | null;
}

const STATUS_LABELS: Record<Category["status"], string> = {
  active: "Active",
  inactive: "Inactive",
};

const STATUS_TONES: Record<Category["status"], "success" | "neutral"> = {
  active: "success",
  inactive: "neutral",
};

/**
 * Fiche d'une catégorie — lecture seule : la modification (nom, slug,
 * description) reste dans la modale de `CategoryManager`, déjà en place et
 * suffisante pour ce geste ponctuel. Cette page répond à un besoin différent
 * — voir d'un coup d'œil ce qu'une catégorie contient réellement, ce
 * qu'aucune vue ne permettait jusqu'ici (le tableau des catégories ne montre
 * qu'un compte, pas la liste).
 */
export function CategoryDetail({ categoryId }: { categoryId: string }) {
  const { data: category, isLoading } = useQuery({
    queryKey: ["admin", "categories", categoryId],
    queryFn: () => adminFetch<Category>(`/categories/${categoryId}`),
  });

  const { data: works } = useQuery({
    queryKey: ["admin", "works", "by-category", categoryId],
    queryFn: () =>
      adminFetch<Paginated<CategoryWork>>(`/works?categoryId=${categoryId}&perPage=100`),
    enabled: Boolean(category),
  });

  const { data: authors } = useQuery({
    queryKey: ["admin", "authors", "options"],
    queryFn: () => adminFetch<Paginated<AuthorOption>>("/authors?perPage=100"),
  });

  if (isLoading || !category) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const fr = category.translations.find((t) => t.locale === "fr");
  const en = category.translations.find((t) => t.locale === "en");

  return (
    <div className="space-y-6">
      <Link
        href="/categories"
        className="text-muted-foreground hover:text-secondary inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Toutes les catégories
      </Link>

      <AdminPageHeader
        title={category.name}
        description={`/livres?category=${category.slug}`}
        actions={
          <Badge variant={STATUS_TONES[category.status]}>
            {STATUS_LABELS[category.status]}
          </Badge>
        }
      />

      <AdminPanel title="Informations">
        <dl className="grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="type-caption">Nom (français)</dt>
            <dd className="text-secondary mt-1 text-sm font-medium">
              {fr?.name ?? category.name}
            </dd>
          </div>
          <div>
            <dt className="type-caption">Nom (anglais)</dt>
            <dd className="text-secondary mt-1 text-sm font-medium">
              {en?.name ?? "Non traduit"}
            </dd>
          </div>
        </dl>

        {fr?.description && (
          <div className="mt-5">
            <dt className="type-caption">Description</dt>
            <div className="mt-1.5">
              <RichText html={fr.description} />
            </div>
          </div>
        )}
      </AdminPanel>

      <AdminPanel
        title="Livres associés"
        description={`${category._count.works} œuvre${category._count.works > 1 ? "s" : ""}.`}
      >
        <DataTable
          caption={`Œuvres de la catégorie ${category.name}`}
          className="rounded-none border-0"
          head={
            <>
              <th scope="col">#</th>
              <th scope="col">Titre</th>
              <th scope="col">Auteur</th>
              <th scope="col">Statut</th>
              <th scope="col" className="text-right!">
                Action
              </th>
            </>
          }
        >
          {!works || works.data.length === 0 ? (
            <DataRowFull colSpan={5}>
              Aucun livre rattaché à cette catégorie pour le moment.
            </DataRowFull>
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
                <td className="text-muted-foreground">
                  {authors?.data.find((author) => author.id === work.authorId)?.penName ??
                    "—"}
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

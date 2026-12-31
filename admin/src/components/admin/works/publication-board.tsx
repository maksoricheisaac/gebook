"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { Button } from "@gebook/shared/ui/button";
import { ErrorState } from "@gebook/shared/ui/states";
import { adminFetch } from "@/src/lib/api/admin-api";
import type { AuthorOption, Paginated } from "@gebook/shared/domain/api-types";
import type { WorkListItem } from "./work-create.schema";
import type { WorkStatus } from "@gebook/shared/domain/work-status";
import { formatDate } from "@gebook/shared/utils/format";

/** Nombre d'œuvres montrées par colonne avant de renvoyer vers la liste complète. */
const PER_COLUMN = 12;

interface Column {
  status: WorkStatus;
  title: string;
  /** Ce que la colonne dit d'une œuvre, sous son titre. */
  caption: (work: WorkListItem) => string;
  emptyLabel: string;
}

/**
 * « Suivi des publications » du document validé : où en est chaque œuvre, du
 * brouillon à la vente.
 *
 * Trois colonnes, trois requêtes — une par statut, grâce au filtre `status` de
 * `GET /admin/works` (tâche B12a). Charger la liste entière puis la répartir
 * ici aurait donné un tableau juste tant que l'espace tient sur une page, et
 * faux ensuite ; chaque colonne compte donc ses propres œuvres, côté serveur.
 *
 * Le document intitule la troisième « Publiée en 2026 ». Elle s'appelle ici
 * « Publiée » tout court : la liste n'est pas filtrée par année, et annoncer
 * une année qu'on ne filtre pas serait un chiffre faux.
 */
export function PublicationBoard() {
  const columns: Column[] = [
    {
      status: "draft",
      title: "Brouillon",
      // Le document écrit « Modifié aujourd'hui » sous un brouillon.
      // `WorkListItem` ne porte pas de date de modification, et `publishedAt`
      // est vide pour un brouillon : inventer une date serait pire que ne rien
      // en dire.
      caption: () => "Pas encore soumise",
      emptyLabel: "Aucun brouillon en cours",
    },
    {
      status: "submitted",
      title: "En relecture",
      caption: () => "En attente de l’équipe GeBook",
      emptyLabel: "Aucune œuvre en relecture",
    },
    {
      status: "published",
      title: "Publiée",
      caption: (work) =>
        work.publishedAt
          ? `En vente depuis le ${formatDate(work.publishedAt)}`
          : "En vente",
      emptyLabel: "Aucune œuvre en vente",
    },
  ];

  const { data: authors } = useQuery({
    queryKey: ["admin", "authors", "options"],
    queryFn: () => adminFetch<Paginated<AuthorOption>>("/authors?perPage=100"),
  });

  const authorName = (authorId: string): string =>
    authors?.data.find((author) => author.id === authorId)?.penName ?? "—";

  return (
    <>
      <AdminPageHeader
        title="Suivi des publications"
        description="Où en est chaque œuvre, du brouillon à la vente."
        actions={
          <Button asChild variant="outline">
            <Link href="/works">Voir toutes les œuvres</Link>
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        {columns.map((column) => (
          <PublicationColumn
            key={column.status}
            column={column}
            authorName={authorName}
          />
        ))}
      </div>
    </>
  );
}

function PublicationColumn({
  column,
  authorName,
}: {
  column: Column;
  authorName: (authorId: string) => string;
}) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "works", "board", column.status],
    queryFn: () =>
      adminFetch<Paginated<WorkListItem>>(
        `/works?perPage=${PER_COLUMN}&status=${column.status}`,
      ),
  });

  return (
    <section className="border-border bg-card rounded-card border">
      <header className="border-border flex items-baseline justify-between gap-3 border-b px-5 py-4">
        <h2 className="type-panel text-secondary">{column.title}</h2>
        {/*
         * Le compteur vient du `total` de cette colonne, pas du nombre de
         * cartes affichées : au-delà de douze, les deux divergent et c'est le
         * total qui dit la vérité.
         */}
        <span className="type-meta tnum">{data ? data.meta.total : "—"}</span>
      </header>

      <div className="p-4">
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                className="bg-paper-200 h-16 animate-pulse rounded-field"
              />
            ))}
          </div>
        ) : isError || !data ? (
          <ErrorState
            description="Cette colonne n’a pas pu être chargée."
            className="border-0 bg-transparent py-6"
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
            >
              Réessayer
            </Button>
          </ErrorState>
        ) : data.data.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-muted-foreground text-sm">{column.emptyLabel}</p>
            {column.status === "draft" && (
              <Button asChild size="sm" variant="outline" className="mt-4">
                <Link href="/works">Ajouter une œuvre</Link>
              </Button>
            )}
          </div>
        ) : (
          <>
            <ul className="space-y-2.5">
              {data.data.map((work) => (
                <li key={work.id}>
                  <Link
                    href={`/works/${work.id}`}
                    className="border-border hover:bg-muted/60 block rounded-field border px-3.5 py-3 transition-colors duration-[var(--duration-fast)]"
                  >
                    <span className="text-secondary block truncate text-sm font-semibold">
                      {work.title}
                    </span>
                    <span className="type-secondary block truncate">
                      {authorName(work.authorId)}
                    </span>
                    <span className="type-meta mt-1 block">{column.caption(work)}</span>
                  </Link>
                </li>
              ))}
            </ul>

            {data.meta.total > data.data.length && (
              <p className="type-meta mt-3 text-center">
                {data.data.length} sur {data.meta.total} —{" "}
                <Link href="/works" className="underline">
                  voir toutes les œuvres
                </Link>
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

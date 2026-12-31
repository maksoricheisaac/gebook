import Link from "next/link";
import type { Metadata } from "next";
import { Download, Info, Lock } from "lucide-react";

import { AccountShell } from "@/src/components/account/account-shell";
import { Pagination } from "@/src/components/catalog/pagination";
import { IdCell } from "@gebook/shared/ui/id-cell";
import { Button } from "@gebook/shared/ui/button";
import { EmptyState } from "@gebook/shared/ui/states";
import { requireUser } from "@/src/lib/server/auth";
import { fetchMyDownloads, type LibraryDownload } from "@/src/lib/server/library";
import { formatDate, formatFileSize, formatTypeLabel } from "@gebook/shared/utils/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes téléchargements",
  robots: { index: false, follow: false },
};

/** Grille commune à l'en-tête et aux lignes : les colonnes doivent s'aligner. */
const COLUMNS =
  "lg:grid lg:grid-cols-[4rem_minmax(0,1fr)_7rem_6rem_12rem_9rem] lg:items-center lg:gap-3";

/**
 * « Mes téléchargements » du document validé : les mêmes colonnes — Livre,
 * Format, Taille, Dernier téléchargement, Action.
 *
 * L'écran lit `GET /library/downloads` (tâche B2, `docs/SPEC_B2_LIBRARY_DOWNLOADS.md`),
 * la seule route qui porte la taille du fichier et la date du dernier
 * téléchargement. Il liste les ouvrages possédés, pas les téléchargements : un
 * livre jamais récupéré y figure, avec « Jamais téléchargé » — c'est précisément
 * celui que le lecteur vient chercher.
 *
 * La différence avec « Ma bibliothèque » est assumée : l'étagère montre ce que
 * l'on possède, cette page montre l'état des fichiers. Le tri vient de l'API
 * (dernier téléchargement décroissant, les jamais téléchargés en dernier) et
 * n'est pas refait ici.
 */
export default async function MyDownloadsPage(props: PageProps<"/mes-telechargements">) {
  const user = await requireUser("/mes-telechargements");

  const searchParams = await props.searchParams;
  const pageParam = Array.isArray(searchParams.page)
    ? searchParams.page[0]
    : searchParams.page;
  const page = Math.max(1, Number(pageParam) || 1);

  const downloads = await fetchMyDownloads(page);

  return (
    <AccountShell
      user={user}
      title="Mes téléchargements"
      description="La taille de chaque fichier et la date à laquelle vous l’avez récupéré."
    >
      {downloads.data.length === 0 ? (
        <EmptyState
          title="Aucun fichier à télécharger"
          description="Les livres numériques que vous achetez apparaissent ici, avec leur taille et la date de votre dernier téléchargement."
        >
          <Button asChild>
            <Link href="/livres">Parcourir le catalogue</Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="border-border rounded-card overflow-hidden border">
            <div
              aria-hidden
              className={`bg-paper-100 border-border type-overline text-muted-foreground hidden border-b px-5 py-3 ${COLUMNS}`}
            >
              <span>#</span>
              <span>Livre</span>
              <span>Format</span>
              <span className="text-right">Taille</span>
              <span>Dernier téléchargement</span>
              <span />
            </div>

            <ul className="divide-border divide-y">
              {downloads.data.map((entry) => (
                <li key={entry.libraryId}>
                  <DownloadRow entry={entry} />
                </li>
              ))}
            </ul>
          </div>

          <p className="type-meta mt-4">
            {downloads.data.length} ouvrage{downloads.data.length > 1 ? "s" : ""} sur{" "}
            {downloads.meta.total}
          </p>
        </>
      )}

      <Pagination
        page={downloads.meta.page}
        totalPages={downloads.meta.totalPages}
        perPage={downloads.meta.perPage}
        total={downloads.meta.total}
        noun="Livre"
        buildHref={(targetPage) =>
          targetPage > 1
            ? `/mes-telechargements?page=${targetPage}`
            : "/mes-telechargements"
        }
      />
    </AccountShell>
  );
}

/**
 * Une ligne de l'historique.
 *
 * Le bouton n'apparaît que si le fichier peut réellement sortir : le quota et le
 * statut d'accès sont vérifiés côté API à chaque remise, et proposer une action
 * qui serait refusée reviendrait à mentir au lecteur. Quand il n'apparaît pas,
 * la raison est écrite à sa place.
 */
function DownloadRow({ entry }: { entry: LibraryDownload }) {
  const quotaReached =
    entry.downloadLimit !== null && entry.downloadCount >= entry.downloadLimit;
  const available = entry.isDownloadable && !quotaReached;

  return (
    <div className={`flex flex-col gap-2 px-5 py-4 ${COLUMNS}`}>
      <IdCell id={entry.libraryId} />

      <span className="min-w-0">
        <Link
          href={`/livres/${entry.workSlug}`}
          className="text-secondary block leading-snug font-semibold hover:underline"
        >
          {entry.workTitle}
        </Link>
        <span className="type-secondary block">{entry.authorName}</span>
      </span>

      <span className="type-meta lg:text-muted-foreground lg:text-sm">
        {formatTypeLabel(entry.formatType)}
        {/*
         * Sous `lg`, les colonnes s'empilent : la taille n'a plus d'en-tête
         * au-dessus d'elle, et « 3,4 Ko » seul sur une ligne ne dit pas de quoi
         * il s'agit. Elle rejoint donc le format sur la même ligne.
         */}
        <span className="lg:hidden"> · {formatFileSize(entry.fileSize)}</span>
      </span>

      <span className="type-meta tnum hidden lg:block lg:text-right lg:text-sm lg:text-muted-foreground">
        {formatFileSize(entry.fileSize)}
      </span>

      <span className="type-meta lg:text-muted-foreground lg:text-sm">
        {entry.lastDownloadedAt ? (
          <>
            <span className="lg:hidden">Dernier téléchargement : </span>
            {formatDate(entry.lastDownloadedAt)}
            {entry.downloadLimit !== null && (
              <span className="type-meta block">
                {entry.downloadCount}/{entry.downloadLimit} téléchargements
              </span>
            )}
          </>
        ) : (
          "Jamais téléchargé"
        )}
      </span>

      <span className="lg:justify-self-end">
        {available ? (
          <Button asChild size="sm" variant="outline">
            {/*
             * Lien direct plutôt que Server Action : le navigateur doit recevoir
             * un flux de fichier, pas naviguer vers une page.
             */}
            <a href={`/api/library/${entry.libraryId}/download`} download>
              <Download aria-hidden />
              Télécharger
              <span className="sr-only"> — {entry.workTitle}</span>
            </a>
          </Button>
        ) : (
          <span className="text-muted-foreground flex items-start gap-2 text-xs leading-snug">
            {quotaReached ? (
              <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            ) : (
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            )}
            {quotaReached
              ? `Limite de ${entry.downloadLimit} téléchargements atteinte.`
              : "Fichier pas encore déposé."}
          </span>
        )}
      </span>
    </div>
  );
}

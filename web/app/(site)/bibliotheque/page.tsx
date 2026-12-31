import Link from "next/link";
import type { Metadata } from "next";
import { Download, Info, Library, Lock } from "lucide-react";

import { AccountShell } from "@/src/components/account/account-shell";
import { BookCover } from "@/src/components/catalog/book-cover";
import { BookGrid } from "@/src/components/catalog/book-grid";
import { Pagination } from "@/src/components/catalog/pagination";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { requireUser } from "@/src/lib/server/auth";
import { fetchWorks, type WorkSummary } from "@/src/lib/server/catalog";
import { formatDate, formatTypeLabel } from "@gebook/shared/utils/format";
import {
  canDownload,
  fetchMyLibrary,
  unavailableReason,
  type LibraryEntry,
} from "@/src/lib/server/library";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ma bibliothèque",
  robots: { index: false, follow: false },
};

/** Messages d'échec du relais de téléchargement, par code de réponse de l'API. */
const DOWNLOAD_FAILURES: Record<string, string> = {
  "403":
    "Le téléchargement a été refusé : votre accès n’est plus valable ou la limite est atteinte.",
  "404":
    "Ce fichier n’est plus disponible. Les informations ci-dessous ont été rafraîchies.",
};

/**
 * « Ma bibliothèque » du document validé : une étagère, pas une liste
 * administrative. La couverture porte la vignette, le titre et l'auteur se
 * lisent dessous, et l'action est au même endroit sur chaque ouvrage.
 *
 * Chaque fiche dit trois choses : ce que le lecteur possède, s'il peut le
 * télécharger maintenant, et sinon pourquoi. Le motif du refus est affiché
 * franchement plutôt que masqué derrière un bouton qui échouerait.
 *
 * Deux éléments du document sont absents, faute de route : le champ « Titre ou
 * auteur » et les filtres « Tous / EPUB / PDF / Récents ». `ListLibraryQuery`
 * n'accepte que `page` et `perPage` — un filtre qui ne porterait que sur la
 * page affichée mentirait dès la deuxième page. Voir
 * `docs/REFONTE_DESIGN_VALIDE.md` §4.
 *
 * Le bouton « Lire » du document n'est pas construit non plus : il suppose un
 * lecteur intégré, que le document lui-même signale « à confirmer ». Seul le
 * téléchargement est proposé, et il fonctionne.
 */
export default async function LibraryPage(props: PageProps<"/bibliotheque">) {
  const user = await requireUser("/bibliotheque");

  const searchParams = await props.searchParams;
  const pageParam = Array.isArray(searchParams.page)
    ? searchParams.page[0]
    : searchParams.page;
  const page = Math.max(1, Number(pageParam) || 1);
  const failure = Array.isArray(searchParams.echec)
    ? searchParams.echec[0]
    : searchParams.echec;

  const library = await fetchMyLibrary(page);

  /*
   * « Pour commencer » : la suggestion qui accompagne l'étagère vide dans le
   * document. Chargée seulement dans ce cas — inutile d'interroger le catalogue
   * pour une bibliothèque garnie — et sans faire échouer la page si le catalogue
   * est momentanément illisible.
   */
  const suggestions = library.meta.total === 0 ? await fetchSuggestions() : [];

  return (
    <AccountShell
      user={user}
      title="Ma bibliothèque"
      description={
        library.meta.total > 0
          ? `${library.meta.total} ${library.meta.total > 1 ? "livres, classés" : "livre, classé"} par date d’achat.`
          : undefined
      }
    >
      {failure && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive-muted/40 text-secondary rounded-card mb-8 border px-4 py-3 text-sm"
        >
          {DOWNLOAD_FAILURES[failure] ??
            "Le téléchargement n’a pas abouti. Veuillez réessayer."}
        </p>
      )}

      {library.data.length === 0 ? (
        <EmptyShelf suggestions={suggestions} />
      ) : (
        <ul className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 sm:gap-x-7 lg:grid-cols-4">
          {library.data.map((entry) => (
            <li key={entry.id}>
              <LibraryItem entry={entry} />
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={library.meta.page}
        totalPages={library.meta.totalPages}
        perPage={library.meta.perPage}
        total={library.meta.total}
        noun="Livre"
        buildHref={(targetPage) =>
          targetPage > 1 ? `/bibliotheque?page=${targetPage}` : "/bibliotheque"
        }
      />
    </AccountShell>
  );
}

/**
 * « Votre première étagère vous attend » — l'état vide du document validé, avec
 * sa suggestion d'ouvrages. Un état vide sans porte de sortie laisse le lecteur
 * bloqué ; celui-ci en propose deux, le catalogue entier et six titres.
 */
function EmptyShelf({ suggestions }: { suggestions: WorkSummary[] }) {
  return (
    <div className="space-y-12">
      <div className="border-border-strong bg-card rounded-card border border-dashed px-6 py-14 text-center">
        <Library aria-hidden className="text-ink-300 mx-auto size-8" />
        <h2 className="type-section text-secondary mx-auto mt-4 max-w-sm text-balance">
          Votre première étagère vous attend
        </h2>
        <p className="text-muted-foreground mx-auto mt-3 max-w-md text-sm text-pretty">
          Les livres que vous achetez apparaissent ici, prêts à être téléchargés, dès que
          le paiement est confirmé.
        </p>
        <Button asChild className="mt-6">
          <Link href="/livres">Parcourir les livres</Link>
        </Button>
      </div>

      {suggestions.length > 0 && (
        <section>
          <h2 className="type-panel text-secondary mb-5">Pour commencer</h2>
          <BookGrid works={suggestions} variant="compact" />
        </section>
      )}
    </div>
  );
}

function LibraryItem({ entry }: { entry: LibraryEntry }) {
  const available = canDownload(entry);
  const reason = unavailableReason(entry);

  return (
    <article className="flex h-full flex-col gap-3">
      <Link
        href={`/livres/${entry.workSlug}`}
        className="block"
        aria-label={`Fiche de ${entry.workTitle}`}
      >
        <BookCover
          title={entry.workTitle}
          authorName={entry.authorName}
          coverPath={entry.coverPath}
          sizes="(min-width: 1024px) 220px, (min-width: 640px) 30vw, 45vw"
        />
      </Link>

      <div className="min-w-0 flex-1">
        <h3 className="text-secondary leading-snug font-semibold">
          <Link href={`/livres/${entry.workSlug}`} className="hover:underline">
            {entry.workTitle}
          </Link>
        </h3>
        <p className="type-secondary">{entry.authorName}</p>
        <p className="type-meta mt-1">
          Ajouté le {formatDate(entry.grantedAt)}
          {entry.downloadLimit !== null &&
            ` · ${entry.downloadCount}/${entry.downloadLimit} téléchargements`}
        </p>
      </div>

      {/*
       * À 390 px, le bouton et l'étiquette de format ne tiennent pas côte à
       * côte dans la carte : un bouton est `whitespace-nowrap`, il gardait sa
       * largeur et poussait l'étiquette dehors — le document entier défilait
       * alors de 33 px. Les deux se répartissent donc sur deux lignes, le
       * format au-dessus de l'action, et retrouvent une seule ligne dès `sm`.
       */}
      <div className="flex flex-wrap items-center gap-2">
        {available ? (
          <>
            <Button asChild size="sm" className="basis-full sm:flex-1 sm:basis-0">
              {/*
               * Lien direct plutôt que Server Action : le navigateur doit
               * recevoir un flux de fichier, pas naviguer vers une page.
               * `download` laisse le nom proposé par l'API s'appliquer.
               */}
              <a href={`/api/library/${entry.id}/download`} download>
                <Download aria-hidden />
                Télécharger
                <span className="sr-only"> — {entry.workTitle}</span>
              </a>
            </Button>
            <Badge variant="tag" className="order-first sm:order-none">
              {formatTypeLabel(entry.formatType)}
            </Badge>
          </>
        ) : (
          <p className="text-muted-foreground flex items-start gap-2 text-xs leading-snug">
            {entry.accessStatus === "active" ? (
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            ) : (
              <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            )}
            {reason}
          </p>
        )}
      </div>
    </article>
  );
}

async function fetchSuggestions(): Promise<WorkSummary[]> {
  try {
    const works = await fetchWorks({ perPage: 6 });
    return works.data;
  } catch {
    return [];
  }
}

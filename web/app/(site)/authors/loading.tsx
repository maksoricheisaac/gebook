import { Container, PageBanner } from "@/src/components/layout/page-shell";
import { AUTHORS_BANNER } from "@/src/components/layout/page-banners";
import { Skeleton } from "@gebook/shared/ui/states";

/**
 * Voir `books/loading.tsx` : le bandeau réel, puis l'annuaire en attente.
 *
 * Les rectangles reprennent la forme d'`AuthorCard` — bandeau marine de 80 px,
 * portrait rond qui chevauche, nom et lieu centrés — pour que l'arrivée des
 * auteurs ne redessine pas la grille.
 */
export default function Loading() {
  return (
    <>
      <PageBanner {...AUTHORS_BANNER}>
        {/* Voir `books/loading.tsx` : la place de la recherche est réservée. */}
        <Skeleton className="rounded-pill h-14 w-full bg-white/15" />
      </PageBanner>

      <Container size="wide" className="mt-section-sm md:mt-section pb-20">
        <div aria-hidden className="flex gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="rounded-pill h-8 w-20" />
          ))}
        </div>

        <div
          aria-busy="true"
          className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <span className="sr-only">Chargement des auteurs…</span>
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="card-surface flex flex-col overflow-hidden">
              <div className="surface-brand-sm h-20 shrink-0" />
              <div className="-mt-10 flex flex-1 flex-col items-center px-5 pb-5">
                <Skeleton className="rounded-pill size-20 ring-4 ring-white" />
                <Skeleton className="mt-3 h-4 w-3/5" />
                <Skeleton className="mt-2 h-3 w-2/5" />
                <Skeleton className="mt-2 h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      </Container>
    </>
  );
}

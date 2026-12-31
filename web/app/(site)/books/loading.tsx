import { Container, PageBanner } from "@/src/components/layout/page-shell";
import { BOOKS_BANNER } from "@/src/components/layout/page-banners";
import { BookGridSkeleton, Skeleton } from "@gebook/shared/ui/states";

/**
 * Écran d'attente du catalogue.
 *
 * Il ne montre pas un indicateur au milieu du vide : le bandeau réel de la
 * page s'affiche tout de suite — il ne dépend d'aucune donnée — et seules la
 * colonne de filtres et la grille attendent. La page ne bouge donc pas quand
 * les œuvres arrivent : elles se posent dans un gabarit déjà en place.
 */
export default function Loading() {
  return (
    <>
      <PageBanner {...BOOKS_BANNER}>
        {/* La recherche du bandeau n'est pas rendue ici — « loading.tsx » ne reçoit
            pas les paramètres d'URL — mais sa place est réservée, sinon son
            arrivée pousse toute la page vers le bas. */}
        <Skeleton className="rounded-pill h-14 w-full bg-white/15" />
      </PageBanner>

      <Container size="wide" className="mt-section-sm md:mt-section pb-20">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
          <div aria-hidden className="hidden flex-col gap-6 lg:flex">
            {Array.from({ length: 3 }, (_, block) => (
              <div key={block} className="flex flex-col gap-2.5">
                <Skeleton className="h-4 w-24" />
                {Array.from({ length: 4 }, (_, row) => (
                  <Skeleton key={row} className="h-4 w-full" />
                ))}
              </div>
            ))}
          </div>

          <div className="min-w-0">
            <Skeleton className="mb-6 h-5 w-48" />
            <BookGridSkeleton count={8} />
          </div>
        </div>
      </Container>
    </>
  );
}

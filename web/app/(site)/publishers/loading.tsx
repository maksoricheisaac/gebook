import { Container, PageBanner } from "@/src/components/layout/page-shell";
import { PUBLISHERS_BANNER } from "@/src/components/layout/page-banners";
import { Skeleton } from "@gebook/shared/ui/states";

/** Voir `books/loading.tsx`. */
export default function Loading() {
  return (
    <>
      <PageBanner {...PUBLISHERS_BANNER}>
        {/* La recherche du bandeau n'est pas rendue ici — « loading.tsx » ne reçoit
            pas les paramètres d'URL — mais sa place est réservée, sinon son
            arrivée pousse toute la page vers le bas. */}
        <Skeleton className="rounded-pill h-14 w-full bg-white/15" />
      </PageBanner>

      <Container className="mt-section-sm md:mt-section pb-20">
        <div aria-busy="true" className="grid gap-5 sm:grid-cols-2">
          <span className="sr-only">Chargement des maisons d’édition…</span>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="card-surface flex flex-col gap-3 p-6">
              <Skeleton className="rounded-cover size-12" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          ))}
        </div>
      </Container>
    </>
  );
}

import { Container, PageBanner } from "@/src/components/layout/page-shell";
import { GENRES_BANNER } from "@/src/components/layout/page-banners";
import { Skeleton } from "@gebook/shared/ui/states";

/** Voir `books/loading.tsx`. */
export default function Loading() {
  return (
    <>
      <PageBanner {...GENRES_BANNER} />

      <Container className="mt-section-sm md:mt-section pb-20">
        <div aria-busy="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <span className="sr-only">Chargement des genres…</span>
          {Array.from({ length: 9 }, (_, index) => (
            <div key={index} className="card-surface flex flex-col gap-2 p-5">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          ))}
        </div>
      </Container>
    </>
  );
}

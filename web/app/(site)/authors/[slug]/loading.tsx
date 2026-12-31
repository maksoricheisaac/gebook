import { Container } from "@/src/components/layout/page-shell";
import { BookGridSkeleton, Skeleton } from "@gebook/shared/ui/states";

/** Voir `books/[slug]/loading.tsx` : le gabarit du profil, sans son contenu. */
export default function Loading() {
  return (
    <>
      <section className="surface-brand surface-hero">
        <Container size="wide" className="py-12 lg:py-16">
          <div aria-busy="true" className="flex flex-col gap-4">
            <span className="sr-only">Chargement du profil…</span>
            <Skeleton className="size-20 rounded-pill bg-white/15" />
            <Skeleton className="h-9 w-72 bg-white/15" />
            <Skeleton className="h-4 w-48 bg-white/15" />
          </div>
        </Container>
      </section>

      <Container size="wide" className="mt-section-sm md:mt-section pb-20">
        <Skeleton className="mb-6 h-6 w-40" />
        <BookGridSkeleton count={4} />
      </Container>
    </>
  );
}

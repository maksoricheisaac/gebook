import { Container } from "@/src/components/layout/page-shell";
import { Skeleton } from "@gebook/shared/ui/states";

/**
 * Écran d'attente d'une fiche d'œuvre.
 *
 * Rien n'y est écrit : le titre, l'auteur et le genre sont justement ce que la
 * page attend. Le squelette reprend donc exactement la grille de la fiche —
 * couverture à gauche, identité et achat à droite, aux mêmes largeurs — pour
 * que l'arrivée des données ne déplace aucun bloc.
 */
export default function Loading() {
  return (
    <Container size="wide">
      <div aria-busy="true" className="pt-8">
        <span className="sr-only">Chargement de la fiche…</span>
        <Skeleton className="h-4 w-64" />
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-12 pb-20 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16">
        <div>
          <div className="mx-auto w-56 sm:w-72 lg:mx-0 lg:w-full">
            <Skeleton className="rounded-cover aspect-2/3 w-full" />
          </div>
          <div className="mx-auto mt-6 w-56 sm:w-72 lg:mx-0 lg:w-full">
            <Skeleton className="rounded-button h-11 w-full" />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="rounded-pill h-6 w-28" />
          <Skeleton className="h-10 w-4/5" />
          <Skeleton className="h-5 w-48" />

          <div className="card-surface mt-4 flex flex-col gap-4 p-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="rounded-field h-16 w-full" />
            <Skeleton className="rounded-field h-16 w-full" />
            <Skeleton className="rounded-button mt-2 h-12 w-full" />
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-4 w-full" />
            ))}
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </Container>
  );
}

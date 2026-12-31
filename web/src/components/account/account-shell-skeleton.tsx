import { Skeleton } from "@gebook/shared/ui/states";

/**
 * Écran d'attente de l'espace lecteur.
 *
 * Contrairement aux pages de listes, le titre ne peut pas s'afficher avant les
 * données : `AccountShell` a besoin du compte connecté pour rendre sa colonne,
 * et le titre de « Ma bibliothèque » tient dans la même grille. Le squelette
 * reproduit donc le gabarit à deux colonnes, aux mêmes mesures, pour que rien
 * ne saute quand le contenu arrive.
 *
 * `rows` dit combien de lignes attendre — assez pour remplir l'écran, jamais
 * assez pour laisser croire à un nombre : ce sont des rectangles gris, pas un
 * décompte.
 */
export function AccountShellSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      aria-busy="true"
      className="container-site py-8 pb-20 sm:py-10"
      data-slot="account-loading"
    >
      <span className="sr-only">Chargement…</span>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] lg:gap-14">
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 shrink-0 rounded-pill" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
          <div className="flex gap-1 lg:flex-col lg:gap-2">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="rounded-field h-10 w-24 lg:w-full" />
            ))}
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-36" />
          </div>

          <div className="mb-8 flex flex-col gap-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-72" />
          </div>

          <div className="card-surface divide-border divide-y">
            {Array.from({ length: rows }, (_, index) => (
              <div key={index} className="flex items-center gap-4 p-5">
                <Skeleton className="rounded-cover h-20 w-14 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-9 w-28 shrink-0 rounded-button" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

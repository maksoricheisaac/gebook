import { cn } from "../utils/utils";

/*
 * Squelette de chargement.
 *
 * Il n'a de sens que s'il a la forme exacte de ce qu'il remplace : un squelette
 * générique qui laisse ensuite sauter la mise en page coûte plus qu'il ne
 * rapporte. Le rayon par défaut est donc celui du champ, le plus courant, et
 * chaque usage pose le sien — `rounded-cover` pour une couverture,
 * `rounded-card` pour une carte, `rounded-pill` pour une pastille.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("bg-muted rounded-field animate-pulse", className)}
      {...props}
    />
  );
}

export { Skeleton };

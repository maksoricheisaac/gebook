import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "../utils/utils";

/*
 * Badge GeBook.
 *
 * Deux familles, et il faut choisir la bonne :
 *   - `tag` : une étiquette de catalogue (format, catégorie). Discrète, en
 *     capitales, elle qualifie sans attirer l'œil ;
 *   - les variantes d'état (`success`, `warning`, `danger`, `info`, `neutral`) :
 *     un statut. Elles portent une pastille colorée en plus de la teinte, parce
 *     que la couleur seule ne doit jamais porter l'information.
 *
 * L'ancienne version affichait les formats en aplat navy plein, ce qui donnait
 * plus de poids visuel au mot « PDF » qu'au titre du livre.
 *
 * Chaque état pose sa teinte pâle en fond et sa teinte *sombre* en texte, et
 * non la couleur de marque : sur la palette validée, le vert de marque ne tient
 * que 4,37:1 sur le vert pâle, et le jaune de marque 1,56:1 sur le jaune pâle —
 * un « En attente » proprement illisible. Les jetons `--*-foreground` existent
 * pour ce cas précis et remontent les quatre états entre 4,95:1 et 12,23:1.
 */
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap transition-colors [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        tag: "text-muted-foreground border-border rounded-sm border bg-transparent px-1.5 py-0.5 text-[0.6875rem] font-semibold tracking-[0.08em] uppercase",
        solid:
          "bg-secondary text-secondary-foreground rounded-sm px-2 py-0.5 text-xs font-semibold",
        accent:
          "bg-accent-muted text-accent-strong rounded-sm px-2 py-0.5 text-[0.6875rem] font-semibold tracking-[0.08em] uppercase",
        neutral:
          "bg-muted text-muted-foreground rounded-full py-1 pr-2.5 pl-2 text-xs font-medium",
        info: "bg-info-muted text-info-foreground rounded-full py-1 pr-2.5 pl-2 text-xs font-medium",
        success:
          "bg-success-muted text-success-foreground rounded-full py-1 pr-2.5 pl-2 text-xs font-medium",
        warning:
          "bg-warning-muted text-warning-foreground rounded-full py-1 pr-2.5 pl-2 text-xs font-medium",
        danger:
          "bg-destructive-muted text-destructive-on-muted rounded-full py-1 pr-2.5 pl-2 text-xs font-medium",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

/** Variantes qui décrivent un état et portent donc une pastille. */
const DOTTED = new Set(["neutral", "info", "success", "warning", "danger"]);

function Badge({
  className,
  variant = "neutral",
  asChild = false,
  children,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    >
      {DOTTED.has(variant ?? "") && (
        <span
          aria-hidden
          className="size-1.5 shrink-0 rounded-full bg-current opacity-70"
        />
      )}
      {/*
       * `Slottable` est indispensable : avec une variante à pastille, le Slot
       * reçoit deux enfants et refuse de fusionner. Il marque donc celui qui
       * porte réellement l'élément cible, la pastille restant à côté.
       */}
      <Slot.Slottable>{children}</Slot.Slottable>
    </Comp>
  );
}

export { Badge, badgeVariants };

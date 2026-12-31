import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { Loader2 } from "lucide-react";

import { cn } from "../utils/utils";

/*
 * Bouton GeBook.
 *
 * Les styles et leur nom dans le code :
 *
 *   default     Principal : l'action de l'écran, en dégradé vert. « Une seule
 *               action principale par écran » : acheter, payer, valider,
 *               publier. Son ombre est teintée de vert plutôt que de bleu, pour
 *               qu'elle appartienne au bouton et non à la page ;
 *   soft        Secondaire : bleu pâle sur texte bleu foncé (7,9:1). L'action de
 *               repli, posée à côté de la principale ;
 *   outline     Contour : la même intention que `soft`, mais sur un fond déjà
 *               coloré ou photographique, où un aplat pâle se perdrait ;
 *   ghost       Discret : l'action tertiaire, dans une barre d'outils ;
 *   destructive Danger : réservé aux opérations sensibles — supprimer,
 *               suspendre, annuler une commande, et rien d'autre ;
 *   accent      Accent : le jaune de marque. Il ne porte jamais de texte blanc
 *               (1,71:1) mais le bleu marine (8,36:1) ; c'est le bouton de la
 *               recherche du hero ;
 *   secondary   l'aplat bleu marine, pour les sections sombres ;
 *   link        l'action qui est en réalité une navigation.
 *
 * Hauteurs : 44 px par défaut, parce que c'est le minimum tactile et qu'un
 * bouton de 40 px n'y arrive pas ; 52 px (`lg`) pour l'achat et pour les actions
 * de hero, celles que l'on cherche du pouce ; 36 px (`sm`) pour les barres
 * d'outils denses, où le bouton n'est jamais seul et où la cible réelle est
 * celle de la barre.
 *
 * Les boutons ronds prennent le rayon de pastille : un carré à 14 px de rayon
 * qui contient une seule icône se lit comme un bouton mal dessiné, pas comme un
 * rond.
 *
 * `isLoading` fait partie de la primitive plutôt que d'être réinventé dans
 * chaque formulaire : le bouton se désactive, garde sa largeur (le libellé reste
 * en place) et annonce l'attente aux lecteurs d'écran via `aria-busy`.
 */
const buttonVariants = cva(
  [
    "group/button relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2",
    "rounded-button border border-transparent text-sm font-bold whitespace-nowrap",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-[var(--duration-fast)] ease-[var(--ease-out)]",
    "outline-none select-none",
    "focus-visible:ring-ring/40 focus-visible:ring-[3px] focus-visible:ring-offset-1 focus-visible:ring-offset-background",
    "active:translate-y-px",
    "disabled:pointer-events-none disabled:opacity-45",
    "aria-disabled:pointer-events-none aria-disabled:opacity-45",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        /* Le dégradé est posé en `bg-[image:var(--gradient-action)]` : la valeur
           elle-même vit dans les jetons, la classe ne fait que la désigner. */
        default: [
          "bg-primary bg-[image:var(--gradient-action)] text-primary-foreground shadow-action",
          "hover:bg-[image:var(--gradient-action-hover)]",
        ],
        soft: "bg-soft text-soft-foreground hover:bg-soft-hover",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary-hover",
        outline:
          "border-border-strong bg-card text-secondary hover:border-secondary/40 hover:bg-muted",
        ghost: "text-secondary hover:bg-muted",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive-hover",
        accent: "bg-accent text-accent-foreground hover:bg-accent-hover",
        link: "text-primary h-auto rounded-pill px-0 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-11 sm:h-9 gap-1.5 px-3.5 text-sm",
        /* 52 px : l'achat, et les actions principales d'un hero ou d'un bandeau. */
        lg: "h-13 px-7 text-base",
        icon: "size-11 rounded-pill",
        "icon-sm": "size-11 sm:size-9 rounded-pill",
        "icon-lg": "size-13 rounded-pill",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  isLoading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    isLoading?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-busy={isLoading || undefined}
      disabled={asChild ? undefined : (disabled ?? isLoading)}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {isLoading && !asChild ? (
        <>
          <Loader2 aria-hidden className="animate-spin" />
          {children}
        </>
      ) : (
        children
      )}
    </Comp>
  );
}

export { Button, buttonVariants };

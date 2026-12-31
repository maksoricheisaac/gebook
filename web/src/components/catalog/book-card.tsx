import Link from "next/link";
import { Eye } from "lucide-react";

import { BookPreview } from "@/src/components/preview/book-preview";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";
import type { WorkSummary } from "@/src/lib/server/catalog";
import { cn } from "@gebook/shared/utils/utils";
import { BookCover } from "./book-cover";

/*
 * Vignette d'ouvrage.
 *
 * Une carte blanche, rayon 18 px, qui monte de 4 px au survol. La couverture
 * n'est jamais rognée : elle garde son rapport 2:3 et toute la largeur de la
 * carte.
 *
 * Trois points qui ne sont pas des détails de mise en forme :
 *
 *   1. **une seule carte par livre**, quel que soit le nombre de formats. Un
 *      ouvrage disponible en PDF et en broché est un ouvrage, pas deux lignes
 *      de catalogue — c'est sur sa fiche que le format se choisit ;
 *   2. **la hauteur du titre est réservée** (deux lignes, toujours). Sans cela,
 *      les prix d'une rangée s'alignent sur des lignes différentes selon la
 *      longueur des titres, et l'œil ne peut plus les comparer ;
 *   3. **le bouton d'extrait est visible au doigt**, pas seulement au survol.
 *      Un contrôle qui n'apparaît qu'au pointeur n'existe pas sur un téléphone.
 *
 * Un seul lien couvre la couverture ET le titre (`::after` étendu). Les deux
 * liens superposés d'une version antérieure faisaient entendre deux fois le
 * même titre aux lecteurs d'écran et doublaient les arrêts au clavier.
 */
export function BookCard({
  work,
  variant = "full",
  priority = false,
  className,
}: {
  work: WorkSummary;
  /** `compact` masque l'étiquette de format, dans les grilles secondaires. */
  variant?: "full" | "compact";
  priority?: boolean;
  className?: string;
}) {
  const hasPreviewableFormat = work.formats.some((format) => format.formatType === "pdf");

  /*
   * Seuls les formats réellement disponibles sont annoncés : afficher « broché »
   * sous une œuvre dont le stock papier est épuisé est un mensonge que le
   * lecteur découvre au moment d'acheter. C'est aussi ce qui décide du « dès »
   * — il n'a de sens qu'avec plusieurs prix possibles.
   */
  const availableFormats = work.formats.filter((format) => format.isAvailable);
  const price = work.priceFrom ? formatPrice(work.priceFrom) : null;

  /*
   * « Gratuit » n'est pas un argument commercial écrit ici : c'est la lecture
   * du prix. Il ne s'affiche que si le prix de départ est réellement nul, et
   * `priceFrom` est une chaîne décimale venue de l'API, jamais un libellé.
   */
  const isFree = work.priceFrom !== null && Number(work.priceFrom) === 0;

  return (
    <article
      className={cn("card-surface card-lift group relative flex flex-col p-3", className)}
    >
      <div className="relative">
        <BookCover
          title={work.title}
          authorName={work.author.penName}
          coverPath={work.coverPath}
          slug={work.slug}
          priority={priority}
          sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 220px"
        />

        {/* Badges flottants, en haut à gauche : ils qualifient la couverture,
            donc ils vivent sur elle. */}
        <div className="pointer-events-none absolute top-2 left-2 flex flex-col items-start gap-1.5">
          {isFree && <Badge variant="highlight">Gratuit</Badge>}
          {variant === "full" && availableFormats[0] && (
            <Badge variant="floating" className="px-2 py-1 text-xs">
              {formatTypeLabel(availableFormats[0].formatType)}
            </Badge>
          )}
        </div>

        {hasPreviewableFormat && (
          <BookPreview
            slug={work.slug}
            trigger={
              <Button
                type="button"
                variant="soft"
                size="icon-sm"
                /* `z-20` : au-dessus du `::after` du lien de titre, qui couvre
                   toute la carte. Sans cela, toucher l'extrait ouvrirait la
                   fiche. */
                /* `size-11` au téléphone : la pastille de 36 px se rate au
                   doigt sur une couverture. Elle reprend sa taille de dessin
                   dès qu'il y a une souris. */
                className="shadow-card absolute top-2 right-2 z-20 size-11 sm:size-9"
              >
                <Eye aria-hidden className="size-4" />
                <span className="sr-only">Lire un extrait de {work.title}</span>
              </Button>
            }
          />
        )}
      </div>

      <div className="mt-3.5 flex flex-1 flex-col px-1 pb-1">
        {/*
         * `min-h` sur deux lignes : la hauteur est réservée même pour un titre
         * d'une seule ligne, ce qui aligne les prix de toute la rangée.
         */}
        <h3 className="type-card text-secondary line-clamp-2 min-h-[2.6em]">
          <Link
            href={`/books/${work.slug}`}
            /* `after:absolute inset-0` étend la zone cliquable à toute la
               vignette sans dupliquer le lien dans l'arbre d'accessibilité. */
            className="hover:text-primary transition-colors duration-[var(--duration-fast)] after:absolute after:inset-0 after:content-['']"
          >
            {work.title}
          </Link>
        </h3>

        <p className="type-secondary mt-1 truncate">{work.author.penName}</p>

        <div className="mt-auto pt-3">
          {price ? (
            <p className="text-secondary tnum font-heading text-compact font-extrabold">
              {/* « 0 FCFA » est exact mais se lit mal : le prix d'un livre
                  gratuit s'écrit « Gratuit ». Le montant reste celui de l'API,
                  seul son libellé change — et seulement s'il n'y a qu'un
                  format : avec un PDF gratuit et un papier payant, « Gratuit »
                  seul laisserait croire que tout l'est. */}
              {isFree && availableFormats.length <= 1 ? (
                "Gratuit"
              ) : (
                <>
                  {availableFormats.length > 1 && (
                    <span className="text-muted-foreground text-sm font-medium">
                      dès{" "}
                    </span>
                  )}
                  {price}
                </>
              )}
            </p>
          ) : (
            <span className="type-secondary">Bientôt disponible</span>
          )}
        </div>
      </div>
    </article>
  );
}

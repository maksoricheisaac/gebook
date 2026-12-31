import Link from "next/link";
import { Eye } from "lucide-react";

import { BookPreview } from "@/src/components/preview/book-preview";
import { Button } from "@gebook/shared/ui/button";
import { formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";
import type { WorkSummary } from "@/src/lib/server/catalog";
import { cn } from "@gebook/shared/utils/utils";
import { BookCover } from "./book-cover";

/*
 * Vignette d'ouvrage.
 *
 * Elle n'est plus une carte. La grille précédente empilait des rectangles blancs
 * bordés et ombrés : quinze cadres identiques dont l'œil ne pouvait plus
 * extraire un livre. Ici la couverture EST la carte, et le texte vit sur le
 * papier de la page, comme dans un catalogue d'éditeur.
 *
 * Ordre de lecture du document validé : couverture → titre → auteur → prix →
 * formats. La catégorie n'y figure pas : répétée sous chaque vignette d'une
 * grille déjà filtrée par genre, elle n'apprenait rien et volait la ligne où
 * les formats disponibles, eux, aident à décider.
 *
 * Un seul lien couvre la couverture ET le titre (`::after` étendu). Les deux
 * liens superposés de la version précédente faisaient entendre deux fois le même
 * titre aux lecteurs d'écran et doublaient les arrêts au clavier.
 */
export function BookCard({
  work,
  variant = "full",
  priority = false,
  className,
}: {
  work: WorkSummary;
  /** `compact` masque les étiquettes de format, dans les grilles secondaires. */
  variant?: "full" | "compact";
  priority?: boolean;
  className?: string;
}) {
  const price = work.priceFrom ? formatPrice(work.priceFrom) : null;
  const hasPreviewableFormat = work.formats.some((format) => format.formatType === "pdf");

  /*
   * Seuls les formats réellement disponibles sont annoncés : afficher « broché »
   * sous une œuvre dont le stock papier est épuisé est un mensonge que le
   * lecteur découvre au moment d'acheter. C'est aussi ce qui décide du « dès »
   * — il n'a de sens qu'avec plusieurs prix possibles.
   */
  const availableFormats = work.formats.filter((format) => format.isAvailable);

  /*
   * « Numérique, broché » : première lettre en capitale, les suivantes non —
   * c'est une énumération, pas une liste d'étiquettes.
   */
  const formatsLabel = availableFormats
    .map((format, index) => {
      const label = formatTypeLabel(format.formatType);
      return index === 0 ? label : label.toLocaleLowerCase("fr-FR");
    })
    .join(", ");

  return (
    <article className={cn("group relative flex flex-col", className)}>
      <div className="relative">
        <BookCover
          title={work.title}
          authorName={work.author.penName}
          coverPath={work.coverPath}
          priority={priority}
          sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 220px"
          className="transition-[transform,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:-translate-y-1 group-hover:shadow-card-hover"
        />
        {hasPreviewableFormat && (
          <BookPreview
            slug={work.slug}
            trigger={
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute top-2 right-2 z-10 size-8 shadow-card-hover"
              >
                <Eye aria-hidden className="size-3.5" />
                <span className="sr-only">Aperçu de {work.title}</span>
              </Button>
            }
          />
        )}
      </div>

      <div className="mt-4 flex flex-1 flex-col gap-1.5">
        <h3 className="type-card text-secondary">
          <Link
            href={`/livres/${work.slug}`}
            /* `after:absolute inset-0` étend la zone cliquable à toute la
               vignette sans dupliquer le lien dans l'arbre d'accessibilité. */
            className="after:absolute after:inset-0 after:content-[''] group-hover:text-primary transition-colors duration-[var(--duration-fast)]"
          >
            {work.title}
          </Link>
        </h3>
        <p className="text-muted-foreground text-sm">{work.author.penName}</p>
        {/*
         * Prix puis formats, sur deux lignes et dans cet ordre : c'est la
         * disposition du document validé. Les étiquettes en pastilles de la
         * version précédente se renvoyaient à la ligne dès deux colonnes sur
         * un téléphone et coupaient le prix en deux.
         */}
        <div className="mt-auto pt-2.5">
          {price ? (
            <p className="text-secondary tnum text-[0.9375rem] font-semibold">
              {availableFormats.length > 1 && (
                <span className="text-muted-foreground font-normal">dès </span>
              )}
              {price}
            </p>
          ) : (
            <span className="type-secondary">Bientôt disponible</span>
          )}

          {variant === "full" && formatsLabel && (
            <p className="type-secondary mt-0.5">{formatsLabel}</p>
          )}
        </div>{" "}
      </div>
    </article>
  );
}

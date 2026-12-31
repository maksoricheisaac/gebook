import Link from "next/link";

import type { Category, WorkSummary } from "@/src/lib/server/catalog";
import { cn } from "@gebook/shared/utils/utils";
import { BookCover } from "./book-cover";

/*
 * Carte de genre.
 *
 * Trois couvertures du genre en éventail sur un fond coloré, le nom, et le
 * nombre réel d'ouvrages. Les couvertures sont de vraies couvertures d'œuvres
 * du genre : c'est ce qui donne à la carte son information — on voit ce qu'on
 * y trouvera avant même de lire le nom.
 *
 * Un genre vide n'a pas de carte. L'appelant les filtre, parce que proposer une
 * porte qui mène à « aucun résultat » est la pire première impression du
 * catalogue.
 *
 * Avec moins de trois œuvres, l'éventail se réduit à ce qui existe — aucune
 * couverture n'est dupliquée pour faire nombre.
 *
 * L'éventail est décoratif : les couvertures s'y recouvrent en partie, donc
 * les couvertures de repli y perdent leur titre. Un titre coupé en deux par la
 * vignette voisine ne renseigne personne ; le motif, lui, reste.
 */

/**
 * Six fonds, attribués de façon stable à partir du slug. Ce sont des teintes de
 * la palette et non des couleurs libres : un genre n'a pas de couleur propre
 * dans le modèle de données, donc la teinte est décorative et doit rester dans
 * la famille de la marque.
 */
const GROUNDS = [
  "bg-ink-900",
  "bg-ink-700",
  "bg-leaf-700",
  "bg-ink-800",
  "bg-leaf-800",
  "bg-ink-600",
] as const;

export function CategoryCard({
  category,
  covers,
  className,
}: {
  category: Category;
  /** Jusqu'à trois œuvres du genre, dans l'ordre d'affichage de l'éventail. */
  covers: WorkSummary[];
  className?: string;
}) {
  const ground = GROUNDS[hashToIndex(category.slug, GROUNDS.length)]!;
  const fan = covers.slice(0, 3);

  return (
    <article
      className={cn("card-surface card-lift group relative overflow-hidden", className)}
    >
      <div className={cn("relative h-40 overflow-hidden", ground)}>
        {/* Halo chaud à l'échelle de la carte. Il évite qu'un aplat ne
            paraisse plat, sans délaver le fond comme le ferait le halo du
            hero, taillé pour une pleine largeur. */}
        <span
          aria-hidden
          className="absolute inset-0"
          style={{ backgroundImage: "var(--halo-warm-sm)" }}
        />

        {fan.length > 0 && (
          <div
            aria-hidden
            className="absolute inset-x-0 -bottom-4 flex items-end justify-center gap-0"
          >
            {fan.map((work, index) => (
              <div
                key={work.id}
                className={cn(
                  "w-20 transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]",
                  /* L'éventail : la couverture centrale est devant et droite,
                     les deux autres s'inclinent de part et d'autre. */
                  index === 0 && "z-10 -mr-6 [transform:rotate(-8deg)_translateY(10px)]",
                  index === 1 && "z-20",
                  index === 2 && "z-10 -ml-6 [transform:rotate(8deg)_translateY(10px)]",
                  "group-hover:[transform:rotate(0deg)_translateY(4px)]",
                )}
              >
                <BookCover
                  title={work.title}
                  authorName={work.author.penName}
                  coverPath={work.coverPath}
                  slug={work.slug}
                  sizes="80px"
                  decorative
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-3 p-4">
        <h3 className="type-card text-secondary min-w-0 truncate">
          <Link
            href={`/livres?category=${category.slug}`}
            className="hover:text-primary transition-colors duration-[var(--duration-fast)] after:absolute after:inset-0 after:content-['']"
          >
            {category.name}
          </Link>
        </h3>
        <span className="type-secondary tnum shrink-0">
          {category.workCount} {category.workCount > 1 ? "livres" : "livre"}
        </span>
      </div>
    </article>
  );
}

/** Hachage déterministe : même slug, même fond, serveur comme client. */
function hashToIndex(value: string, modulo: number): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 1000003;
  }
  return hash % modulo;
}

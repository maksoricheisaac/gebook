import { resolveAssetUrl } from "@gebook/shared/utils/assets";
import { cn } from "@gebook/shared/utils/utils";
import { CoverImage } from "./cover-image";

/*
 * Couverture d'un ouvrage.
 *
 * Deux règles tiennent tout ce fichier :
 *
 *   1. la couverture n'est jamais recadrée, filtrée ni recouverte. Son rapport
 *      est 2:3, celui d'un livre, et non 3:4, celui d'une photo ;
 *   2. une œuvre sans couverture n'affiche jamais un aplat uni ni une icône
 *      générique. Elle reçoit une couverture composée, tirée de ses propres
 *      données, qui se lit comme une couverture d'éditeur.
 *
 * La tranche (`.book-spine`) donne son épaisseur à l'objet : c'est ce qui fait
 * la différence entre une image dans un cadre et un livre posé.
 */
export function BookCover({
  title,
  authorName,
  coverPath,
  slug,
  sizes,
  priority = false,
  decorative = false,
  className,
}: {
  title: string;
  authorName: string;
  coverPath: string | null;
  /**
   * Graine du modèle de repli. Le slug est stable et unique, là où deux œuvres
   * peuvent partager un titre ; à défaut, le titre fait l'affaire.
   */
  slug?: string;
  sizes: string;
  priority?: boolean;
  /**
   * Vignette purement décorative, trop petite ou trop recouverte pour qu'un
   * titre y soit lisible — l'éventail d'une carte de genre, par exemple. La
   * couverture de repli garde son motif et perd son texte : un titre coupé en
   * deux par la couverture voisine ne renseigne personne.
   */
  decorative?: boolean;
  className?: string;
}) {
  const source = resolveAssetUrl(coverPath);
  const fallback = (
    <FallbackCover
      title={title}
      authorName={authorName}
      seed={slug ?? title}
      decorative={decorative}
    />
  );

  return (
    <div
      className={cn(
        // `@container` : le titre de la couverture de repli se dimensionne sur
        // la largeur de la vignette, pas sur celle de l'écran. La même
        // couverture reste donc juste en grille de 2 comme en grille de 4.
        "book-spine rounded-cover bg-paper-200 relative aspect-2/3 overflow-hidden @container",
        "ring-ink-900/10 shadow-card ring-1",
        className,
      )}
    >
      {source ? (
        <CoverImage src={source} sizes={sizes} priority={priority} fallback={fallback} />
      ) : (
        fallback
      )}
    </div>
  );
}

/**
 * Couverture en volume : perspective légère, tranche, reflet et ombre portée.
 *
 * Réservée au hero de l'accueil et à la fiche livre — les deux endroits où une
 * seule couverture porte l'écran. En grille, la même perspective appliquée à
 * vingt vignettes donnerait une étagère de travers.
 *
 * La rotation est posée en CSS plutôt qu'en image : la couverture reste la
 * vraie image téléversée, à sa définition, et rien n'est « recouvert » au sens
 * de la règle ci-dessus — l'inclinaison est un point de vue, pas un filtre.
 *
 * Sous `prefers-reduced-motion`, la perspective reste : ce n'est pas une
 * animation, c'est une mise en page. Seule la réaction au survol disparaît,
 * par la règle globale.
 */
export function BookCover3D({
  title,
  authorName,
  coverPath,
  slug,
  sizes,
  priority = false,
  className,
}: {
  title: string;
  authorName: string;
  coverPath: string | null;
  slug?: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("[perspective:1600px]", className)}>
      <div className="relative [transform-style:preserve-3d] [transform:rotateY(-14deg)_rotateX(3deg)]">
        <BookCover
          title={title}
          authorName={authorName}
          coverPath={coverPath}
          slug={slug}
          sizes={sizes}
          priority={priority}
          className="shadow-card-hover"
        />

        {/*
         * Reflet : une bande claire en diagonale, très basse en opacité. Elle
         * est en `mix-blend-overlay` pour suivre la couverture au lieu de la
         * blanchir — sur une couverture sombre, un voile blanc opaque la
         * délaverait.
         */}
        <span
          aria-hidden
          className="rounded-cover pointer-events-none absolute inset-0 mix-blend-overlay"
          style={{
            backgroundImage:
              "linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 38%) 50%, transparent 62%)",
          }}
        />

        {/*
         * Ombre portée au sol. Posée sous la couverture et floutée, elle
         * ancre le livre ; sans elle, la perspective donne un objet qui
         * flotte.
         */}
        <span
          aria-hidden
          className="bg-ink-950/25 absolute -bottom-5 left-[8%] -z-10 h-5 w-[84%] rounded-[50%] blur-xl"
        />
      </div>
    </div>
  );
}

/*
 * ---------------------------------------------------------------------------
 * Couverture composée, faute d'image téléversée
 * ---------------------------------------------------------------------------
 *
 * Six modèles géométriques, chacun avec son encre. Le choix est dérivé de la
 * graine : il est donc stable entre le serveur et le client — un tirage
 * aléatoire provoquerait une erreur d'hydratation — et une même œuvre garde sa
 * couverture d'une visite à l'autre.
 *
 * Les motifs sont des `<pattern>` SVG en ligne plutôt que des images : ils
 * pèsent quelques centaines d'octets, se redimensionnent sans perte, et ne
 * demandent aucune requête réseau sur une grille qui peut en compter vingt.
 *
 * Aucun modèle ne porte de texte autre que le titre et l'auteur réels de
 * l'œuvre. Rien n'est inventé.
 */

interface CoverModel {
  /**
   * Aplat de fond, pris dans les primitives de la palette.
   *
   * Référence `var(--…)` et non valeur littérale : ces deux champs partent
   * dans un `style={{ … }}` en ligne, où le navigateur résout la variable.
   * La couverture générée suit donc la palette si elle bouge, au lieu d'en
   * figer une copie — ce que faisaient ces six modèles jusqu'ici.
   */
  ground: string;
  /** Teinte du motif, toujours la même famille que l'aplat. */
  ink: string;
  pattern: (id: string) => React.ReactElement;
}

const MODELS: CoverModel[] = [
  {
    ground: "var(--ink-900)",
    ink: "var(--paper-000)",
    // Arcs concentriques, depuis le coin bas gauche.
    pattern: (id) => (
      <pattern id={id} width="48" height="48" patternUnits="userSpaceOnUse">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="0" cy="48" r="12" />
          <circle cx="0" cy="48" r="24" />
          <circle cx="0" cy="48" r="36" />
        </g>
      </pattern>
    ),
  },
  {
    ground: "var(--ink-700)",
    ink: "var(--paper-000)",
    // Rayures diagonales.
    pattern: (id) => (
      <pattern
        id={id}
        width="18"
        height="18"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="6" height="18" fill="currentColor" />
      </pattern>
    ),
  },
  {
    ground: "var(--leaf-700)",
    ink: "var(--paper-000)",
    // Trame de points.
    pattern: (id) => (
      <pattern id={id} width="22" height="22" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="2.5" fill="currentColor" />
      </pattern>
    ),
  },
  {
    ground: "var(--ink-800)",
    ink: "var(--gold-500)",
    // Chevrons.
    pattern: (id) => (
      <pattern id={id} width="32" height="26" patternUnits="userSpaceOnUse">
        <path
          d="M0 20 L16 6 L32 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        />
      </pattern>
    ),
  },
  {
    ground: "var(--ink-950)",
    ink: "var(--ink-400)",
    // Cercles concentriques réguliers.
    pattern: (id) => (
      <pattern id={id} width="56" height="56" patternUnits="userSpaceOnUse">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="28" cy="28" r="8" />
          <circle cx="28" cy="28" r="18" />
          <circle cx="28" cy="28" r="27" />
        </g>
      </pattern>
    ),
  },
  {
    ground: "var(--leaf-900)",
    ink: "var(--gold-500)",
    // Triangles alternés.
    pattern: (id) => (
      <pattern id={id} width="28" height="28" patternUnits="userSpaceOnUse">
        <path d="M14 4 L26 24 L2 24 Z" fill="currentColor" />
      </pattern>
    ),
  },
];

function FallbackCover({
  title,
  authorName,
  seed,
  decorative = false,
}: {
  title: string;
  authorName: string;
  seed: string;
  decorative?: boolean;
}) {
  const index = hashToIndex(seed, MODELS.length);
  const model = MODELS[index]!;
  /*
   * L'identifiant du `<pattern>` doit être unique dans le document : vingt
   * vignettes partageant `id="motif"` ne peindraient que la première. Il est
   * dérivé de la graine, donc identique côté serveur et côté client.
   */
  const patternId = `cover-${index}-${hashToIndex(seed, 100000)}`;

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ backgroundColor: model.ground }}
    >
      <svg
        aria-hidden
        className="absolute inset-0 h-full w-full"
        style={{ color: model.ink, opacity: 0.18 }}
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>{model.pattern(patternId)}</defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/*
       * Le texte est posé sur un voile sombre en dégradé, pas directement sur
       * le motif : sur les modèles clairs, un titre blanc sur chevrons jaunes
       * descendait sous le seuil de lisibilité.
       */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />

      <div className="relative flex h-full w-full flex-col justify-between p-[7%]">
        <span aria-hidden className="h-0.5 w-[22%] shrink-0 bg-white/70" />

        {decorative ? null : (
          <>
            <span className="font-heading line-clamp-5 text-[clamp(0.85rem,7cqw,1.6rem)] leading-[1.14] font-extrabold tracking-[-0.02em] text-balance text-white">
              {title}
            </span>

            {/* 80 % et pas 70 % : sur le fond le plus clair du nuancier
                (« --leaf-700 »), 70 % tombait à 4,00:1 une fois le voile
                retiré du calcul. 80 % tient 4,69:1 sur ce même fond, et le
                titre reste en blanc pur au-dessus. */}
            <span className="truncate text-[clamp(0.5rem,2.6cqw,0.72rem)] font-semibold tracking-[0.14em] text-white/80 uppercase">
              {authorName}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/** Hachage déterministe : même graine, même résultat, serveur comme client. */
function hashToIndex(value: string, modulo: number): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 1000003;
  }
  return hash % modulo;
}

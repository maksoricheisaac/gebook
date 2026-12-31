import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * La carte de partage, commune aux trois images Open Graph du site.
 *
 * Elle est écrite en styles en ligne, et pas avec les classes du design
 * system : `ImageResponse` rend le JSX avec satori, qui ne connaît ni Tailwind
 * ni les variables CSS. Les valeurs ci-dessous sont donc les seules copies
 * assumées de la palette hors de `tokens.css`, au même titre que le nuancier
 * de l'éditeur riche — à revérifier si les jetons bougent.
 *
 * La police est celle que `@vercel/og` embarque, Geist. Plus Jakarta Sans, qui
 * porte le reste du site, n'est distribuée qu'en `woff2` par `@fontsource`, un
 * format que satori ne lit pas : la servir ici demanderait d'ajouter un binaire
 * de police au dépôt pour trois images. Geist n'est pas un intrus — c'est déjà
 * la famille des tableaux de données du back-office (`--font-data`).
 */

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const INK_900 = "#042a56";
const INK_300 = "#b1cbe9";
const PAPER_50 = "#f6f8fb";
const GOLD_500 = "#fdbb19";
const WHITE = "#ffffff";

/*
 * Le bloc-marque est lu une fois par processus, pas à chaque image. S'il est
 * introuvable — chemin inattendu dans une image `standalone`, par exemple — la
 * carte sort sans lui plutôt qu'en 500 : une image de partage dégradée vaut
 * mieux qu'un lien qui ne s'aperçoit pas du tout.
 */
const logo: string | null = await readFile(
  join(process.cwd(), "public", "logo_gebook.png"),
)
  .then((buffer) => `data:image/png;base64,${buffer.toString("base64")}`)
  .catch(() => null);

export interface BrandCard {
  /**
   * Surtitre en capitales : « Livre », « Auteur »… Absent sur la carte du
   * site, où il ne ferait que répéter le bloc-marque posé juste en dessous.
   */
  overline?: string;
  title: string;
  /** Ligne secondaire. Toujours une donnée réelle, jamais un remplissage. */
  subtitle?: string | null;
}

export function brandCard({ overline, title, subtitle }: BrandCard) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: INK_900,
        borderTop: `12px solid ${GOLD_500}`,
        padding: "64px 72px",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        {overline ? (
          <div
            style={{
              display: "flex",
              fontSize: 24,
              letterSpacing: 6,
              color: GOLD_500,
              textTransform: "uppercase",
            }}
          >
            {overline}
          </div>
        ) : null}
        <div
          style={{
            display: "flex",
            // Un titre long doit rétrécir, pas déborder : satori ne connaît pas
            // `clamp()`, donc la taille se choisit ici, à la longueur réelle.
            fontSize: title.length > 60 ? 54 : title.length > 32 ? 68 : 84,
            lineHeight: 1.1,
            color: WHITE,
          }}
        >
          {title}
        </div>
        {subtitle ? (
          <div style={{ display: "flex", fontSize: 34, color: INK_300 }}>{subtitle}</div>
        ) : null}
      </div>

      {logo ? (
        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            backgroundColor: PAPER_50,
            borderRadius: 12,
            padding: "14px 20px",
          }}
        >
          {/* Le bloc-marque ne s'inverse pas : sur fond marine, il est posé
              sur une plaque ivoire, comme dans l'en-tête du site.

              `next/image` n'a rien à faire ici : ce JSX n'est pas rendu par un
              navigateur mais par satori, qui ne connaît que `<img>` et une
              source en `data:`. La règle vise le LCP d'une page ; cette image
              est un PNG produit une fois côté serveur. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={270} height={89} alt="" />
        </div>
      ) : (
        <div style={{ display: "flex", fontSize: 32, color: PAPER_50 }}>GeBook</div>
      )}
    </div>
  );
}

/** Coupe un texte à `max` caractères, sur un mot, sans jamais couper net. */
export function trim(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

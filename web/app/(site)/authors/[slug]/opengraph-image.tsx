import { ImageResponse } from "next/og";

import { fetchAuthor } from "@/src/lib/server/catalog";
import { OG_CONTENT_TYPE, OG_SIZE, brandCard, trim } from "@/src/lib/og/card";

export const alt = "Profil d'un auteur sur GeBook";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

/**
 * Image de partage d'un auteur : son nom de plume, et le nombre d'œuvres que
 * l'API rapporte — pas un décompte reconstitué, pas une accroche inventée.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const author = await fetchAuthor(slug).catch(() => null);

  return new ImageResponse(
    author
      ? brandCard({
          overline: "Auteur",
          title: trim(author.penName, 70),
          subtitle:
            author.workCount > 0
              ? `${author.workCount} œuvre${author.workCount > 1 ? "s" : ""} sur GeBook`
              : null,
        })
      : brandCard({ title: "Lisez les auteurs africains" }),
    size,
  );
}

import { ImageResponse } from "next/og";

import { fetchWork } from "@/src/lib/server/catalog";
import { OG_CONTENT_TYPE, OG_SIZE, brandCard, trim } from "@/src/lib/og/card";

export const alt = "Fiche d'une œuvre sur GeBook";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

/**
 * Image de partage d'une œuvre : son titre et son auteur, rien d'autre.
 *
 * Pas de couverture : les fichiers sont servis par le relais privé et la
 * plupart des œuvres n'en ont pas — la carte générée par `BookCover` n'existe
 * que dans le navigateur. Un titre lisible vaut mieux qu'un cadre vide.
 *
 * Si l'œuvre est introuvable, la carte sort au nom du site plutôt qu'en
 * erreur : l'image de partage ne doit jamais faire tomber la page.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const work = await fetchWork(slug).catch(() => null);

  return new ImageResponse(
    work
      ? brandCard({
          overline: "Livre",
          title: trim(work.title, 90),
          subtitle: work.author.penName,
        })
      : brandCard({ title: "Lisez les auteurs africains" }),
    size,
  );
}

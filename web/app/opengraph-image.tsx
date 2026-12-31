import { ImageResponse } from "next/og";

import { OG_CONTENT_TYPE, OG_SIZE, brandCard } from "@/src/lib/og/card";

export const alt = "GeBook — la plateforme numérique des éditeurs et auteurs africains";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

/**
 * Image de partage du site, servie pour toute page qui n'en a pas de plus
 * précise. Sans elle, un lien GeBook collé dans une conversation arrivait nu.
 */
export default function Image() {
  return new ImageResponse(
    brandCard({
      title: "Lisez les auteurs africains",
      subtitle:
        "Éditeurs, collectifs et auteurs indépendants, en numérique et en papier.",
    }),
    size,
  );
}

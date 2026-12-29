"use client";

import { useEffect } from "react";

import { ServerErrorScreen } from "@/src/components/layout/error-screens";
import { Button } from "@gebook/shared/ui/button";

/**
 * Limite d'erreur du site public.
 *
 * Elle entoure le contenu du groupe sans démonter `app/(site)/layout.tsx` :
 * l'en-tête, le panier et le pied de page restent en place, comme le montre le
 * document validé. C'est ce qui distingue cet écran de celui de la racine —
 * ici, on repart vraiment de la page, pas d'une feuille blanche.
 */
export default function SiteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ServerErrorScreen
      onRetry={
        <Button size="lg" onClick={() => retry()}>
          Réessayer
        </Button>
      }
    />
  );
}

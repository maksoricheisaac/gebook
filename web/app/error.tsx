"use client";

import { useEffect } from "react";

import { ServerErrorScreen } from "@/src/components/layout/error-screens";
import { Button } from "@gebook/shared/ui/button";

/**
 * Limite d'erreur de la racine.
 *
 * Elle n'attrape que ce qui échappe aux limites plus proches : une erreur de
 * rendu du site public est traitée par `app/(site)/error.tsx`, qui conserve
 * l'en-tête et le pied de page. Ici, la disposition racine est seule montée —
 * d'où un écran qui tient debout sans chrome.
 *
 * Les 404 ne passent pas par là : `notFound()` est un cas attendu, servi par
 * les fichiers `not-found.tsx`.
 */
export default function ErrorPage({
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

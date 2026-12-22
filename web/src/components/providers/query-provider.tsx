"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import { BrowserApiError } from "@/src/lib/api/browser-api";

/**
 * TanStack Query, monté dans le site public
 * pour les seuls composants interactifs (aperçu de livre) : les pages publiques sont
 * rendues côté serveur et n'ont rien à mettre en cache côté client. Un client par
 * session de navigation — `useState` garantit qu'il n'est créé qu'une fois, pas à
 * chaque rendu.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            // Un 4xx (droits insuffisants, ressource absente…) ne se corrige
            // pas en réessayant : le seul effet d'un retry ici est la fenêtre
            // où `isLoading` redevient faux entre l'échec et la tentative
            // suivante, pendant laquelle `error` est encore `null` — la page
            // affiche alors un message générique au lieu du message réel du
            // backend. Seules les pannes (réseau, 5xx) valent une nouvelle
            // tentative.
            //
            // `BrowserApiError` et non `AdminApiError` : depuis le retrait du
            // back-office hérité, les seules requêtes montées ici côté site
            // public lèvent des `AccountApiError` (sécurité du compte) ou des
            // erreurs d'aperçu. Tester la sous-classe admin ne reconnaissait
            // plus aucun 4xx et les réessayait tous. La classe de base les
            // couvre toutes.
            retry: (failureCount, error) =>
              error instanceof BrowserApiError && error.statusCode < 500
                ? false
                : failureCount < 1,
          },
        },
      }),
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

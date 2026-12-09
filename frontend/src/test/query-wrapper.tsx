import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";

/**
 * Monte un composant sous un `QueryClientProvider` neuf.
 *
 * Un client par rendu, jamais partagé : un cache qui survit d'un test au
 * suivant ferait passer un test grâce aux données d'un autre, et l'ordre
 * d'exécution deviendrait significatif.
 *
 * `retry: false` est indispensable, pas une optimisation. Par défaut TanStack
 * Query réessaie trois fois avec un délai croissant : un test d'état d'erreur
 * attendrait alors plusieurs secondes avant de voir ce qu'il vérifie, ou
 * expirerait.
 */
export function renderWithQuery(ui: React.ReactElement): RenderResult {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

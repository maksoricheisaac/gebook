import { type ProxyRouteContext, proxyToApi } from "@/src/lib/server/bff-proxy";

/**
 * Relais authentifié vers les routes de l'auteur connecté (`/authors/me/*`).
 *
 * Distinct du relais `/api/admin` : ces routes ne vivent pas sous `/admin` et
 * ne sont pas scopées à un espace actif. L'API y retrouve la fiche d'auteur
 * par `authors.user_id` — jamais par un identifiant reçu du client — et
 * refuse un compte qui n'en a pas.
 *
 * `GET` seulement : les quatre routes concernées sont des lectures.
 */
export async function GET(
  request: Request,
  context: ProxyRouteContext,
): Promise<Response> {
  return proxyToApi(request, (await context.params).path, {
    upstreamPrefix: "authors",
    forwardOrigin: true,
  });
}

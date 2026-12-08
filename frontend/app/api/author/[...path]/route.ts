import { type ProxyRouteContext, proxyToApi } from "@/src/lib/server/bff-proxy";

/**
 * Relais authentifié vers l'espace auteur (`/authors/me/...`).
 * Lecture seule (`GET`) : l'espace auteur ne consomme que des statistiques et listes.
 */
export async function GET(
  request: Request,
  context: ProxyRouteContext,
): Promise<Response> {
  return proxyToApi(request, (await context.params).path, {
    upstreamPrefix: "authors",
  });
}

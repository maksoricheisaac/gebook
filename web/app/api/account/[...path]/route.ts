import { type ProxyRouteContext, proxyToApi } from "@/src/lib/server/bff-proxy";

/**
 * Relais authentifié vers les routes de compte (`/auth/me`,
 * `/auth/me/password`, `/auth/me/2fa*`).
 */
function proxy(request: Request, path: string[]): Promise<Response> {
  return proxyToApi(request, path, {
    upstreamPrefix: "auth",
    forwardOrigin: true,
  });
}

/**
 * `GET` pour l'état de la double authentification (`/auth/me/2fa`), seule
 * lecture de ce relais : les autres routes de compte sont des écritures.
 */
export async function GET(
  request: Request,
  context: ProxyRouteContext,
): Promise<Response> {
  return proxy(request, (await context.params).path);
}

export async function PATCH(
  request: Request,
  context: ProxyRouteContext,
): Promise<Response> {
  return proxy(request, (await context.params).path);
}

export async function POST(
  request: Request,
  context: ProxyRouteContext,
): Promise<Response> {
  return proxy(request, (await context.params).path);
}

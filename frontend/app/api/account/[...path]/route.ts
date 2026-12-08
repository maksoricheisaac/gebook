import { type ProxyRouteContext, proxyToApi } from "@/src/lib/server/bff-proxy";

/**
 * Relais authentifié vers les routes de compte (`/auth/me`, `/auth/me/password`).
 */
function proxy(request: Request, path: string[]): Promise<Response> {
  return proxyToApi(request, path, {
    upstreamPrefix: "auth",
    forwardOrigin: true,
  });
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

import { type ProxyRouteContext, proxyToApi } from "@/src/lib/server/bff-proxy";

/**
 * Relais authentifié vers l'API d'administration (`/admin/...`).
 *
 * Transmet le cookie de session httpOnly et l'espace actif (`activeTenantId`)
 * côté serveur Next.js tout en conservant `Origin` pour `OriginGuard`.
 */
function proxy(request: Request, path: string[]): Promise<Response> {
  return proxyToApi(request, path, {
    upstreamPrefix: "admin",
    includeActiveTenant: true,
    forwardOrigin: true,
    responseHeaders: ["content-type", "content-disposition"],
  });
}

export async function GET(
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

export async function PUT(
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

export async function DELETE(
  request: Request,
  context: ProxyRouteContext,
): Promise<Response> {
  return proxy(request, (await context.params).path);
}

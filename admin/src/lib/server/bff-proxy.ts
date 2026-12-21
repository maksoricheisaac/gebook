import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { apiBaseUrl } from "@/src/lib/server/api";
import {
  ACTIVE_TENANT_COOKIE_NAME,
  API_ACTIVE_TENANT_COOKIE_NAME,
  API_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/src/lib/shared/session-cookie";

type StreamingRequestInit = RequestInit & { duplex?: "half" };

export interface ProxyRouteContext {
  params: Promise<{ path: string[] }>;
}

export interface ProxyToApiOptions {
  /** Préfixe cible côté API NestJS (ex. `"admin"`, `"auth"`, `"authors"`). */
  upstreamPrefix: string;
  /** Retransmet le cookie `ACTIVE_TENANT_COOKIE_NAME` en plus de la session. */
  includeActiveTenant?: boolean;
  /** Retransmet `Origin` pour les routes protégées par `OriginGuard`. */
  forwardOrigin?: boolean;
  /**
   * En-têtes de réponse relayés vers le navigateur. Défaut : `content-type`
   * seul.
   *
   * **C'est une liste blanche, et tout le reste est jeté silencieusement** —
   * y compris `set-cookie` et les en-têtes de cache. Sans effet aujourd'hui,
   * l'authentification passant par les Server Actions et non par ce relais ;
   * mais c'est un piège pour la première route proxifiée qui aura besoin d'y
   * poser un cookie, car l'échec sera muet : la réponse arrivera avec le bon
   * statut et sans la session (audit 2026-12-08, D-10b).
   */
  responseHeaders?: readonly string[];
}

/**
 * Relais BFF générique vers l'API NestJS.
 *
 * Lit le cookie de session httpOnly côté serveur Next.js pour le retransmettre
 * à l'API sans exposer le jeton au JavaScript navigateur, et relaie le corps
 * des requêtes en streaming (`duplex: "half"`) afin d'éviter la mise en mémoire
 * complète des téléversements volumineux (PDF, EPUB, couvertures).
 */
export async function proxyToApi(
  request: Request,
  path: readonly string[],
  options: ProxyToApiOptions,
): Promise<Response> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const activeTenantId = options.includeActiveTenant
    ? cookieStore.get(ACTIVE_TENANT_COOKIE_NAME)?.value
    : undefined;

  const incomingUrl = new URL(request.url);
  const encodedPath = path.map(encodeURIComponent).join("/");
  const targetUrl = new URL(`${apiBaseUrl()}/${options.upstreamPrefix}/${encodedPath}`);
  targetUrl.search = incomingUrl.search;

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    headers.set("content-type", contentType);
  }

  if (token) {
    const forwardedCookies = [`${API_SESSION_COOKIE_NAME}=${token}`];
    if (activeTenantId) {
      forwardedCookies.push(`${API_ACTIVE_TENANT_COOKIE_NAME}=${activeTenantId}`);
    }
    headers.set("cookie", forwardedCookies.join("; "));
  }

  if (options.forwardOrigin) {
    // Reprend `Origin` tel qu'envoyé par le navigateur : derrière un proxy inverse
    // TLS, `incomingUrl.origin` peut refléter le schéma interne HTTP.
    const browserOrigin = request.headers.get("origin");
    headers.set("origin", browserOrigin ?? incomingUrl.origin);
  }

  const hasBody =
    request.method !== "GET" && request.method !== "HEAD" && request.body !== null;

  const init: StreamingRequestInit = {
    method: request.method,
    headers,
    ...(hasBody ? { body: request.body, duplex: "half" } : {}),
  };

  const response = await fetch(targetUrl, init);

  const responseHeaders = new Headers();
  for (const name of options.responseHeaders ?? ["content-type"]) {
    const value = response.headers.get(name);
    if (value) {
      responseHeaders.set(name, value);
    }
  }

  return new NextResponse(response.body, {
    status: response.status,
    headers: responseHeaders,
  });
}

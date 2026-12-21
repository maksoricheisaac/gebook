import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";

/**
 * Filtre rapide : toute page du back-office exige la présence du cookie de
 * session admin.
 *
 * Comme sur le site public, ce n'est **pas** le contrôle qui compte. Il évite
 * seulement un aller-retour vers l'API pour un visiteur manifestement anonyme.
 * La vérification réelle — session encore valide, compte non bloqué, rôle
 * plateforme ou adhésion de tenant — est faite par `requireAdminAccess()` dans
 * le layout, qui interroge l'API NestJS, elle-même protégée par `AuthGuard` et
 * `RolesGuard`. Un cookie présent mais périmé est donc rejeté à l'étape
 * suivante, jamais traité comme un accès légitime.
 *
 * `/connexion` et les relais `/api/*` sont exclus : la page de connexion doit
 * rester atteignable sans session, et les relais portent leur propre contrôle.
 */
export function proxy(request: NextRequest): NextResponse {
  if (request.cookies.has(SESSION_COOKIE_NAME)) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/connexion", request.url);
  const { pathname, search } = request.nextUrl;
  if (pathname !== "/") {
    loginUrl.searchParams.set("retour", `${pathname}${search}`);
  }
  return NextResponse.redirect(loginUrl);
}

export const config = {
  /*
   * Tout sauf : la connexion, les relais API, les fichiers statiques de Next et
   * les quelques fichiers servis à la racine. Le back-office n'a aucune page
   * publique — l'inclusion par défaut est donc le bon réglage, à l'inverse du
   * site public où seules trois sections sont protégées.
   */
  matcher: ["/((?!connexion|api/|_next/|favicon.ico|robots.txt).*)"],
};

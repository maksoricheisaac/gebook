import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiFetch, ApiError } from "@/src/lib/server/api";
import type { CurrentUser } from "@gebook/shared/domain/auth-shared";
import { destinationFor, resolveAccountLinks } from "@/src/lib/shared/account-links";
import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";
import { resolveActiveTenant } from "@/src/lib/server/tenant";

export { destinationFor, resolveAccountLinks };
export type { CurrentUser };

/**
 * Utilisateur courant, lu côté serveur.
 *
 * Un Server Component ne reçoit aucun cookie automatiquement : celui du visiteur est
 * lu ici puis retransmis explicitement à l'API, qui reste la seule à savoir si la
 * session est encore valide (compte bloqué entre-temps, session expirée…).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }

  try {
    return await apiFetch<CurrentUser>("/auth/me", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      revalidate: 0,
    });
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 401) {
      return null;
    }
    throw error;
  }
}

/** Redirige vers la connexion si personne n'est authentifié. */
export async function requireUser(redirectTo?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(redirectTo ? `/login?redirect=${encodeURIComponent(redirectTo)}` : "/login");
  }
  return user;
}

/**
 * Redirige vers la connexion si personne n'est authentifié, et vers l'espace lecteur
 * si le compte n'a aucun des rôles requis — un cumul de rôles suffit (règle métier n° 23).
 */
export async function requireRole(
  roles: string[],
  redirectTo?: string,
): Promise<CurrentUser> {
  const user = await requireUser(redirectTo);
  if (!roles.some((role) => user.roles.includes(role))) {
    redirect("/my-account");
  }
  return user;
}

/**
 * Destination après connexion/inscription, en tenant compte des adhésions de
 * tenant en plus des rôles globaux — un membre de tenant (owner/admin/editor…)
 * n'a que le rôle global `reader`, jamais `admin` (brief §7) : `destinationFor()`
 * seul ne peut donc pas le distinguer d'un lecteur ordinaire.
 */
export async function resolveDestination(roles: string[]): Promise<string> {
  const { memberships } = await resolveActiveTenant();
  return resolveAccountLinks(roles, memberships).destination;
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiFetch, ApiError } from "@/src/lib/server/api";
import {
  destinationFor,
  resolveAccountLinks,
  type CurrentUser,
} from "@/src/lib/shared/auth-shared";
import {
  API_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/src/lib/shared/session-cookie";
import { resolveActiveTenant } from "@/src/lib/server/tenant";
import type { TenantMembership } from "@/src/lib/shared/tenant-shared";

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
      headers: { cookie: `${API_SESSION_COOKIE_NAME}=${token}` },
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
export async function requireUser(retour?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(retour ? `/connexion?retour=${encodeURIComponent(retour)}` : "/connexion");
  }
  return user;
}

/**
 * Redirige vers la connexion si personne n'est authentifié, et vers l'espace lecteur
 * si le compte n'a aucun des rôles requis — un cumul de rôles suffit (règle métier n° 23).
 */
export async function requireRole(
  roles: string[],
  retour?: string,
): Promise<CurrentUser> {
  const user = await requireUser(retour);
  if (!roles.some((role) => user.roles.includes(role))) {
    redirect("/mon-espace");
  }
  return user;
}

/**
 * Destination après connexion — toujours la racine du back-office.
 *
 * Le site public arbitre ici entre bibliothèque, espace auteur et
 * administration, selon les rôles et les adhésions de tenant. Ce back-office
 * n'a qu'une seule destination : son tableau de bord. Rejouer le tri par rôle
 * serait non seulement inutile, mais trompeur — c'est `requireAdminAccess()`
 * qui décide si la personne a quelque chose à voir ici, et l'API NestJS qui
 * refuse ses appels dans le cas contraire.
 */
export async function resolveDestination(): Promise<string> {
  return Promise.resolve("/");
}

export interface AdminAccess {
  user: CurrentUser;
  /** Rôle plateforme (`admin`) — distinct du rôle de tenant porté par `activeTenant`. */
  isPlatformAdmin: boolean;
  memberships: TenantMembership[];
  activeTenant: TenantMembership | null;
}

/**
 * Porte d'entrée du back-office (`(admin)/layout.tsx`) : un platform_admin
 * passe toujours, un membre de tenant passe s'il a au moins un espace actif,
 * n'importe qui d'autre repart vers l'espace lecteur. La protection réelle des
 * données reste RLS + `TenantAccessGuard` côté API — ceci ne fait qu'éviter
 * d'afficher un back-office à quelqu'un qui n'y a stricement rien à faire.
 */
export async function requireAdminAccess(retour = "/"): Promise<AdminAccess> {
  const user = await requireUser(retour);
  const isPlatformAdmin = user.roles.includes("admin");

  // La double authentification est obligatoire pour un administrateur
  // plateforme (brief §2.4) : tant qu'elle n'est pas active, le back-office
  // reste fermé et la personne est envoyée vers le parcours de configuration.
  //
  // Cette redirection rend le parcours praticable ; elle ne le protège pas.
  // La protection réelle est côté API, dans `RolesGuard`, qui refuse toute
  // route `@Roles('admin')` au même compte — un appel direct à l'API avec un
  // cookie valide ne contourne donc rien.
  //
  // `/admin/securite` vit dans le groupe de routes `(securite)`, pas `(admin)` :
  // sans cela, la cible de cette redirection repasserait par ce même contrôle,
  // en boucle.
  if (isPlatformAdmin && user.twoFactorRequired) {
    redirect("/securite");
  }

  const { memberships, activeTenant } = await resolveActiveTenant();

  if (!isPlatformAdmin && memberships.length === 0) {
    // Compte authentifié mais sans aucun droit ici. Le site public renvoyait ce
    // cas vers `/mon-espace` ; cette route n'existe pas dans le back-office, et
    // une redirection muette vers un autre domaine ne dirait rien à la personne.
    redirect("/acces-refuse");
  }

  return { user, isPlatformAdmin, memberships, activeTenant };
}

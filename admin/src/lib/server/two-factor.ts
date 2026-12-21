import { cookies } from "next/headers";
import { apiFetch } from "@/src/lib/server/api";
import {
  API_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/src/lib/shared/session-cookie";
import type { TwoFactorStatus } from "@/src/components/admin/settings/two-factor.schema";

/**
 * État de la double authentification du compte connecté, lu côté serveur.
 *
 * Même indirection que `getCurrentUser()` : un Server Component ne reçoit aucun
 * cookie automatiquement, celui du visiteur est donc retransmis explicitement à
 * l'API. `revalidate: 0` parce que cet état change par l'action de la personne
 * elle-même, et qu'une carte de sécurité affichant un état périmé serait pire
 * qu'inutile.
 */
export async function getTwoFactorStatus(): Promise<TwoFactorStatus> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  return apiFetch<TwoFactorStatus>("/auth/me/2fa", {
    headers: { cookie: `${API_SESSION_COOKIE_NAME}=${token ?? ""}` },
    revalidate: 0,
  });
}

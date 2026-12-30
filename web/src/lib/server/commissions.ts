import { cookies } from "next/headers";
import type { AuthorRevenue, AuthorSale } from "@gebook/shared/domain/api-types";
import { ApiError, apiFetch } from "@/src/lib/server/api";
import type {
  Paginated,
  PlatformStatistics,
  RevenueTimeseriesPoint,
} from "@gebook/shared/domain/api-types";
import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";

export type { PlatformStatistics, RevenueTimeseriesPoint };

/*
 * Revenus d'auteur et chiffres de la plateforme, côté serveur.
 *
 * Tous les montants restent des chaînes décimales : ils ne sont ni additionnés
 * ni reformatés ici, seulement affichés. Les totaux viennent de PostgreSQL, qui
 * sait sommer des décimaux exactement — refaire la somme en JavaScript
 * réintroduirait précisément le flottant que la règle n° 12 interdit.
 */

/*
 * Formes et intitulés partagés : le back-office montre le même historique de
 * ventes à la même personne. Réexportés pour que les appelants existants de ce
 * module ne changent pas d’import.
 */
export type { AuthorRevenue, AuthorSale } from "@gebook/shared/domain/api-types";
export { PAYOUT_STATUS_LABELS } from "@gebook/shared/domain/payout-status";

async function authHeaders(): Promise<Record<string, string>> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : {};
}

/**
 * `null` lorsque le compte connecté n'a pas de fiche d'auteur rattachée : ce
 * n'est pas une erreur, seulement un espace auteur qui n'a rien à montrer
 * (règle n° 4 — un auteur peut exister sans compte, et l'inverse aussi).
 */
export async function fetchAuthorRevenue(): Promise<AuthorRevenue | null> {
  try {
    return await apiFetch<AuthorRevenue>("/authors/me/revenue", {
      headers: await authHeaders(),
      revalidate: 0,
    });
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 403) {
      return null;
    }
    throw error;
  }
}

export async function fetchAuthorSales(page = 1): Promise<Paginated<AuthorSale>> {
  return apiFetch<Paginated<AuthorSale>>("/authors/me/sales", {
    query: { page },
    headers: await authHeaders(),
    revalidate: 0,
  });
}

import { apiFetch } from "@/src/lib/server/api";
import type { Paginated } from "@gebook/shared/domain/api-types";

/**
 * Profil public d'un tenant (Phase 5, vitrine). Distinct de `TenantMembership`
 * (`tenant-shared.ts`, back-office) : ce type ne porte que ce qu'un visiteur
 * anonyme a le droit de voir, reflet de `TenantPublicProfileResponse` côté API.
 */
export interface TenantPublicProfile {
  slug: string;
  name: string;
  type: string;
  description: string | null;
  logoPath: string | null;
  coverPath: string | null;
  website: string | null;
  socialLinks: Record<string, string> | null;
}

/** Ligne de l'annuaire public (`/publishers`) — reflet de `TenantPublicSummaryResponse`. */
export interface TenantPublicSummary {
  slug: string;
  name: string;
  type: string;
  description: string | null;
  logoPath: string | null;
}

/** Même cache léger que le reste du catalogue public (`catalog.ts`). */
const TENANT_REVALIDATE = 60;

export function fetchTenantPublicProfile(slug: string): Promise<TenantPublicProfile> {
  return apiFetch<TenantPublicProfile>(`/tenants/public/${encodeURIComponent(slug)}`, {
    revalidate: TENANT_REVALIDATE,
  });
}

export function fetchTenantsPublic(
  filters: { q?: string; page?: number; perPage?: number } = {},
): Promise<Paginated<TenantPublicSummary>> {
  return apiFetch<Paginated<TenantPublicSummary>>("/tenants/public", {
    query: { ...filters },
    revalidate: TENANT_REVALIDATE,
  });
}

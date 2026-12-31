/**
 * Liens de navigation du site public vers les espaces de la personne connectée.
 *
 * Ne vit volontairement PAS dans `@gebook/shared` : ces fonctions renvoient
 * des destinations du **site public**, et le back-office n'en a aucun usage —
 * il n'a qu'une seule destination après connexion, sa propre racine
 * (`resolveDestination()`, `admin/src/lib/server/auth.ts`). Avant
 * l'extraction, `admin/` en importait une copie qu'il se contentait de
 * ré-exporter sans jamais l'appeler : la mutualiser aurait partagé du code
 * mort.
 *
 * Les destinations d'administration sont désormais **absolues** : le
 * back-office est une autre application, sur un autre domaine. Leurs chemins
 * ont aussi changé — `/admin/oeuvres` est devenu `/oeuvres`, la racine du
 * back-office étant déjà l'administration.
 */
import { adminUrl } from "@/src/lib/shared/admin-url";

/** Sous-ensemble de `TenantMembership` (`tenant-shared.ts`) réellement lu ici. */
interface MembershipStatus {
  status: "active" | "invited" | "suspended";
}

/** Destination après connexion ou inscription, comme dans la version PHP. */
export function destinationFor(roles: string[]): string {
  if (roles.includes("admin")) {
    return adminUrl();
  }
  if (roles.includes("author")) {
    return "/auteur/tableau-de-bord";
  }
  return "/mon-espace";
}

export interface AccountLinks {
  /** Cible du lien « Mon espace » du menu de compte. */
  destination: string;
  /**
   * Accès direct à la gestion des œuvres, sans repasser par le tableau de
   * bord — seulement pour un membre de tenant (pas un platform_admin, qui a
   * déjà « Administration ») ayant un espace actif : c'est lui qui n'avait
   * jusqu'ici aucun raccourci vers son propre catalogue depuis l'en-tête.
   */
  worksHref: string | null;
}

/**
 * Liens du menu de compte, dérivés des rôles globaux ET des adhésions de
 * tenant — même distinction que `resolveDestination()` (`auth.ts`) : un
 * membre de tenant (owner/admin/editor…) n'a que le rôle global `reader`,
 * jamais `admin` (brief §7), donc `destinationFor()` seul l'enverrait à tort
 * vers `/mon-espace` au lieu de son espace de gestion.
 *
 * Fonction pure (pas de `next/headers`) : `SiteHeader` la calcule une fois,
 * côté serveur, à partir des adhésions déjà résolues par
 * `resolveActiveTenant()`, puis transmet le résultat à `UserMenu` ET
 * la barre de navigation basse — une seule source de vérité, là où les deux dupliquaient
 * chacun leur propre appel à `destinationFor()` avant ce correctif.
 */
export function resolveAccountLinks(
  roles: string[],
  memberships: MembershipStatus[],
): AccountLinks {
  if (roles.includes("admin")) {
    return { destination: adminUrl(), worksHref: null };
  }
  if (memberships.some((membership) => membership.status === "active")) {
    return { destination: adminUrl(), worksHref: adminUrl("/oeuvres") };
  }
  return { destination: destinationFor(roles), worksHref: null };
}

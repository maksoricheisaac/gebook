import type { TenantMemberRole, TenantType } from "@gebook/shared/domain/tenant-shared";

/**
 * Les trois espaces que le back-office abrite.
 *
 * Le document validé montre **deux barres latérales distinctes** — « Espace
 * éditeur » et « Espace auteur » — dans la même application, plus celle de
 * l'administration GeBook. Ce ne sont pas trois applications : ce sont trois
 * compositions de la même liste, choisies par le rôle de la personne dans
 * l'espace actif.
 *
 * Rien ici n'autorise quoi que ce soit. La navigation décide de ce qu'on
 * montre ; RLS décide de ce qu'on peut lire et écrire, et c'est elle qui
 * tranche en cas de désaccord.
 */
export type AdminSpaceKind = "platform" | "publisher" | "author";

export function adminSpaceKind(
  isPlatformAdmin: boolean,
  role: TenantMemberRole | null,
  tenantType?: TenantType | null,
): AdminSpaceKind {
  if (isPlatformAdmin) return "platform";
  if (role === "author") return "author";
  /*
   * Un auteur indépendant est propriétaire de son propre espace : son rôle est
   * `owner`, jamais `author`. Le lui servir comme un éditeur lui proposait
   * « Auteurs associés » et « Équipe » pour un espace où il est seul, et le
   * nommait « Éditeur » alors qu'il publie sous son nom. C'est le type de
   * l'espace, et non le rôle, qui le distingue.
   */
  return tenantType === "independent_author" ? "author" : "publisher";
}

/** Intitulé de l'espace, repris en tête du fil d'Ariane et sous l'identité. */
export const SPACE_LABEL: Record<AdminSpaceKind, string> = {
  platform: "Administration",
  publisher: "Éditeur",
  author: "Auteur",
};

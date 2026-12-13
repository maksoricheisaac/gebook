/**
 * Ce que l'API expose d'un utilisateur authentifié.
 *
 * Écrit à la main, comme les DTO du catalogue : `passwordHash` ne doit jamais
 * pouvoir sortir par accident parce que quelqu'un aura élargi une sélection Prisma.
 * Même raison pour le secret TOTP, qui n'a aucun champ où atterrir ici.
 */

/** Dupliqué volontairement depuis `TwoFactorService` : importer le service
 * depuis un DTO créerait un cycle (le service importe ce DTO via
 * `AuthService`). Une chaîne de cinq caractères ne mérite pas un module
 * commun. */
const ADMIN_ROLE = 'admin';

export interface AuthUserResponse {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  roles: string[];
  /**
   * Le second facteur TOTP est-il actif et confirmé ? Un booléen, jamais le
   * secret ni la moindre information permettant de le reconstituer.
   */
  twoFactorEnabled: boolean;
  /**
   * Le compte doit-il activer le TOTP avant d'accéder à l'administration ?
   * Vrai pour un administrateur qui ne l'a pas encore configuré — c'est ce
   * champ que lit le frontend pour rediriger vers `/admin/securite`.
   */
  twoFactorRequired: boolean;
}

export function toAuthUserResponse(user: {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  roles: string[];
  twoFactorEnabled?: boolean;
}): AuthUserResponse {
  const twoFactorEnabled = user.twoFactorEnabled ?? false;

  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    roles: user.roles,
    twoFactorEnabled,
    // Dérivé plutôt que stocké : la règle « un administrateur doit activer le
    // TOTP » appartient au rôle, pas au compte, et un changement de rôle doit
    // la faire basculer immédiatement sans migration de données.
    twoFactorRequired: user.roles.includes(ADMIN_ROLE) && !twoFactorEnabled,
  };
}

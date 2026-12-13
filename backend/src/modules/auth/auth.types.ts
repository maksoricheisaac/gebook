/** Utilisateur authentifié, tel qu'attaché à la requête par `AuthGuard`. */
export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  roles: string[];
  /**
   * Second facteur TOTP actif et confirmé. Résolu par `SessionService` en même
   * temps que les rôles : `TwoFactorEnforcementGuard` s'en sert pour refuser
   * l'administration à un administrateur qui ne l'a pas encore configuré, sans
   * requête supplémentaire par appel.
   */
  twoFactorEnabled: boolean;
}

/** Métadonnées de requête utiles à la session et à la journalisation. */
export interface RequestMeta {
  ip: string;
  userAgent?: string;
}

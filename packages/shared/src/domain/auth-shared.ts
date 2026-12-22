/**
 * Types et fonctions pures partagés entre code serveur et composants client.
 *
 * Séparés de `auth.ts` pour une seule raison : `auth.ts` importe `next/headers`, que
 * Next.js refuse de voir atteindre un composant client, même transitivement via un
 * simple import de valeur. Ce fichier n'importe rien de tel — un composant client
 * comme `MobileMenu` peut donc s'en servir sans risque.
 */

export interface CurrentUser {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  roles: string[];
  /** Second facteur TOTP actif et confirmé. */
  twoFactorEnabled: boolean;
  /**
   * Le compte doit-il activer la 2FA avant d'accéder à l'administration ?
   * Vrai pour un administrateur qui ne l'a pas encore configurée — calculé par
   * l'API (`toAuthUserResponse`), jamais déduit ici : la règle appartient au
   * serveur, qui l'applique de toute façon dans `RolesGuard`.
   */
  twoFactorRequired: boolean;
}

/**
 * Valide le paramètre `retour` (destination post-connexion/inscription)
 * comme un chemin interne, jamais une redirection ouverte vers un autre
 * site (audit pré-production). `startsWith("/")` seul laisse passer les
 * URL protocol-relative (`//evil.com`, que le navigateur résout comme
 * `https://evil.com`) et les variantes antislash (`/\evil.com`, traitée de
 * la même façon par certains navigateurs) : les deux sont explicitement
 * rejetées ici, en plus d'exiger un chemin absolu du site.
 */
export function safeRedirectPath(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/")) {
    return undefined;
  }
  if (value.startsWith("//") || value.startsWith("/\\")) {
    return undefined;
  }
  return value;
}

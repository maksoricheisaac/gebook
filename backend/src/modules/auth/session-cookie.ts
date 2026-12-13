import type { CookieOptions } from 'express';

/**
 * Nom et attributs du cookie de session (audit §32).
 *
 * Le préfixe `__Host-` impose `Secure`, l'absence de `Domain` et `Path=/` — des
 * garanties que le navigateur applique lui-même. Il n'a de sens qu'en production,
 * où l'API sert forcément du HTTPS : en local, `Secure` empêcherait le cookie de
 * repartir vers l'API sur un simple `http://localhost`.
 */
const isProduction = process.env.NODE_ENV === 'production';

export const SESSION_COOKIE_NAME = isProduction
  ? '__Host-gebook_session'
  : 'gebook_session';

export const SESSION_TTL_DAYS = 30;

/**
 * Cookie de l'étape intermédiaire de connexion (mot de passe vérifié, second
 * facteur TOTP en attente — voir `PendingLoginService`).
 *
 * Un cookie, et non un champ renvoyé dans le corps de la réponse : le jeton
 * n'a aucune raison d'être lisible par du JavaScript, et `httpOnly` le met
 * hors de portée d'une injection de script. Il porte en revanche
 * `sameSite: 'strict'` là où la session se contente de `'lax'` — à la
 * différence d'une session, ce jeton ne sert jamais à afficher une page
 * atteinte depuis un lien externe, seulement à poster le formulaire de code
 * depuis le site lui-même. La restriction est donc gratuite, et ferme une
 * classe entière d'attaques par requête intersites sur la dernière étape de
 * la connexion.
 */
export const PENDING_LOGIN_COOKIE_NAME = isProduction
  ? '__Host-gebook_pending_login'
  : 'gebook_pending_login';

export function pendingLoginCookieOptions(expiresAt: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/',
    expires: expiresAt,
  };
}

/** Options du cookie « vidé » de l'étape intermédiaire — mêmes attributs, sans expiration. */
export function clearedPendingLoginCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/',
  };
}

export function sessionCookieOptions(expiresAt: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  };
}

/** Options du cookie « vidé » à la déconnexion : mêmes attributs, sans quoi le navigateur en garderait une trace. */
export function clearedSessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  };
}

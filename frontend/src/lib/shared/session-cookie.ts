/**
 * Doit rester identique au nom calculé par `new_stack/backend/src/modules/auth/session-cookie.ts` :
 * c'est le frontend qui lit ce cookie côté serveur pour savoir qui est connecté, et
 * `proxy.ts` qui vérifie sa seule présence avant même d'appeler l'API.
 */
const isProduction = process.env.NODE_ENV === "production";

export const SESSION_COOKIE_NAME = isProduction
  ? "__Host-gebook_session"
  : "gebook_session";

/**
 * Cookie de l'étape intermédiaire de connexion (mot de passe vérifié, code
 * TOTP en attente). Doit rester identique à `PENDING_LOGIN_COOKIE_NAME` côté
 * API, pour la même raison que ci-dessus.
 *
 * Ne vaut jamais une session : il ne donne accès qu'aux routes de vérification
 * du second facteur. `proxy.ts` ne doit donc surtout pas le traiter comme une
 * preuve d'authentification.
 */
export const PENDING_LOGIN_COOKIE_NAME = isProduction
  ? "__Host-gebook_pending_login"
  : "gebook_pending_login";

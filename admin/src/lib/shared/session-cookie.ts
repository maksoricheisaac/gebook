/**
 * Cookies du back-office — **délibérément distincts de ceux du site public**.
 *
 * Deux noms, deux rôles :
 *
 * - `SESSION_COOKIE_NAME` est le nom sous lequel le navigateur conserve le jeton
 *   pour `admin.gebook.org`. Il diffère de celui du site public
 *   (`gebook_session`) pour deux raisons. En production, le préfixe `__Host-`
 *   interdit l'attribut `Domain` : le cookie est déjà cloisonné à son hôte, et
 *   le nom distinct n'est qu'une clarté supplémentaire. En développement en
 *   revanche, le site public (`localhost:3000`) et le back-office
 *   (`localhost:3002`) partagent le même hôte — **les ports ne cloisonnent pas
 *   les cookies** : sans nom distinct, se connecter au back-office écraserait la
 *   session du site public, et réciproquement.
 *
 * - `API_SESSION_COOKIE_NAME` est le nom attendu par l'API NestJS
 *   (`api/src/modules/auth/session-cookie.ts`). Le jeton lui est réémis sous
 *   ce nom par les relais côté serveur. L'API n'a donc **rien** à connaître du
 *   cloisonnement : c'est un détail de transport propre au navigateur.
 *
 * Conséquence voulue : une session de lecteur obtenue sur `gebook.org` n'ouvre
 * aucune porte sur `admin.gebook.org`, et une faille de script sur le site
 * public ne peut pas atteindre la session d'administration.
 */
const isProduction = process.env.NODE_ENV === "production";

/** Nom du cookie de session tel que le navigateur le conserve pour le back-office. */
export const SESSION_COOKIE_NAME = isProduction
  ? "__Host-gebook_admin_session"
  : "gebook_admin_session";

/** Nom du cookie de session attendu par l'API NestJS, pour la réémission serveur-à-serveur. */
export const API_SESSION_COOKIE_NAME = isProduction
  ? "__Host-gebook_session"
  : "gebook_session";

/**
 * Cookie de l'étape intermédiaire de connexion (mot de passe vérifié, second
 * facteur TOTP ou code e-mail en attente).
 *
 * Cloisonné de la même manière, et pour la même raison, que la session.
 * Il ne vaut jamais une session : il n'ouvre que les routes de vérification du
 * second facteur. `proxy.ts` ne doit donc jamais le traiter comme une preuve
 * d'authentification.
 */
export const PENDING_LOGIN_COOKIE_NAME = isProduction
  ? "__Host-gebook_admin_pending_login"
  : "gebook_admin_pending_login";

/** Nom attendu par l'API pour ce même cookie intermédiaire. */
export const API_PENDING_LOGIN_COOKIE_NAME = isProduction
  ? "__Host-gebook_pending_login"
  : "gebook_pending_login";

/**
 * Espace de travail actif, choisi dans le sélecteur de tenant.
 *
 * Même cloisonnement, même raison que la session : en développement, le site
 * public et le back-office partagent l'hôte `localhost`, et un nom commun
 * ferait que changer d'espace ici changerait aussi celui du site public.
 *
 * Ce cookie ne vaut **aucun** droit : l'API revérifie à chaque appel que le
 * compte est bien membre du tenant demandé (`TenantAccessGuard` + RLS). Le
 * falsifier ne donne donc accès à rien — il indique une préférence d'affichage,
 * pas une autorisation.
 */
export const ACTIVE_TENANT_COOKIE_NAME = isProduction
  ? "__Host-gebook_admin_active_tenant"
  : "gebook_admin_active_tenant";

/** Nom attendu par l'API pour ce même cookie, lors de la réémission serveur-à-serveur. */
export const API_ACTIVE_TENANT_COOKIE_NAME = "gebook_active_tenant";

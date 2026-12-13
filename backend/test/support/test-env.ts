/**
 * Frontière d'environnement de la suite de tests.
 *
 * Chargé par `setupFiles` (déclaré dans `jest.config.cjs`, dont
 * `jest-e2e.config.cjs` hérite : les deux suites passent donc par ici) :
 * `setupFiles` s'exécute **avant** que le fichier de test
 * n'importe quoi que ce soit, donc avant `AppModule` et avant que
 * `ConfigModule` ne lise `.env.<NODE_ENV>` puis `.env`. C'est le seul moment
 * où l'on peut encore décider ce que l'application verra.
 *
 * Pourquoi ce fichier existe : sans lui, la suite héritait de la configuration
 * personnelle du développeur. Un `backend/.env` contenant `STORAGE_DRIVER=r2`
 * avec de vrais identifiants Cloudflare suffisait à ce que les tests de
 * téléversement écrivent dans le bucket de production. Ce n'est pas une
 * hypothèse : c'est arrivé le 2026-10-16 (voir `reports/software-engineering-
 * audit.md` §0, constat F-14). Un harnais de test doit définir son propre
 * environnement, jamais hériter de celui de la machine.
 *
 * Règle : tout ce qui peut sortir du processus — stockage d'objets, SMTP,
 * antivirus, API de prestataire de paiement — est neutralisé ici, par valeur
 * et non par confiance.
 */

/**
 * Chaîne vide, et non `delete`. `@nestjs/config` fusionne les fichiers `.env`
 * avec `process.env` ; une clé simplement supprimée de `process.env` est
 * aussitôt réapprovisionnée par la valeur du fichier. Une chaîne vide, elle,
 * l'emporte — et toutes les variables neutralisées ci-dessous sont déclarées
 * `@IsOptional() @IsString()` dans `src/config/environment.ts`, donc `''`
 * passe la validation et est interprétée comme « non configuré » par les
 * services qui la lisent (`MailService`, `VirusScanService`, les pilotes de
 * paiement).
 */
function neutralize(...keys: readonly string[]): void {
  for (const key of keys) {
    process.env[key] = '';
  }
}

// `test` n'est pas cosmétique : `LoginThrottleService` et le `ThrottlerGuard`
// global (voir `app.module.ts`) sautent leurs limites dans ce mode, sans quoi
// une suite qui enchaîne des dizaines de requêtes produirait des 429 sans
// rapport avec ce qui est testé.
process.env.NODE_ENV = 'test';

// Jamais `r2` en test, quelle que soit la configuration locale. Les
// identifiants sont vidés en plus du pilote : si un futur changement de code
// instanciait le pilote R2 sans relire `STORAGE_DRIVER`, il n'aurait toujours
// aucun identifiant avec lequel joindre Cloudflare.
process.env.STORAGE_DRIVER = 'local';
neutralize(
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
);

// `MailService` exige les quatre à la fois ; vidées, il journalise au lieu
// d'envoyer. Les 16 specs qui vérifient un envoi substituent déjà `MailService`
// par `test/support/fake-mail.ts` — ceci couvre les autres, celles qui
// déclenchent un e-mail sans s'y intéresser.
neutralize('SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM');
neutralize('CONTACT_RECIPIENT_EMAIL');

// `VirusScanService.isConfigured()` est piloté par la seule présence de
// `CLAMAV_HOST` : vidé, aucun socket n'est ouvert vers un démon ClamAV.
// `test/support/fake-virus-scanner.ts` reste la doublure des specs qui testent
// le scan lui-même.
neutralize('CLAMAV_HOST');

// Aucun appel réseau vers un prestataire réel. Le choix du prestataire vient
// de la base (`Setting.default_payment_provider`), pas de l'environnement :
// les specs installent elles-mêmes le pilote `fake`. Vider les identifiants de
// repli rend en prime `admin-payment-providers.e2e-spec.ts` déterministe — il
// affirme `configured: false` pour `saspay`, ce qui ne tenait jusqu'ici que
// parce que le `.env` du développeur se trouvait ne pas définir ses
// identifiants.
process.env.PAYMENT_ENV = 'sandbox';
neutralize(
  'SASPAY_API_KEY',
  'SASPAY_WEBHOOK_SECRET',
  'SASPAY_COUNTRY',
  'SASPAY_NETWORK',
  'SASPAY_FEE_CHARGE_MODE',
);

// `TurnstileGuard` court-circuite déjà sa vérification en `NODE_ENV=test`, donc
// aucun appel ne part vers `challenges.cloudflare.com`. Cette ligne est une
// ceinture en plus de la bretelle : si ce court-circuit disparaissait un jour,
// `TurnstileService` partirait avec la clé secrète de test publique de
// Cloudflare (toujours acceptée, liée à aucun compte) et non avec celle de
// l'installation. Même valeur que `DEVELOPMENT_TURNSTILE_SECRET_KEY` dans
// `src/config/environment.ts`.
process.env.TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';

// Clé de chiffrement des secrets TOTP, fixée pour la suite : `test/support/
// two-factor.ts` chiffre lui-même des secrets d'enrôlement pour préparer ses
// fixtures, et doit employer exactement la même clé que le service qui les
// relira. Une valeur figée ici, plutôt que celle du `.env` du développeur, est
// aussi ce qui rend ces tests reproductibles d'une machine à l'autre.
process.env.TOTP_ENCRYPTION_KEY = 'c'.repeat(64);

/**
 * Base de données. `TEST_DATABASE_URL` est le moyen propre de pointer une base
 * jetable sans toucher à son `.env` — c'est ce que la documentation recommande.
 *
 * À défaut, on retombe sur `DATABASE_URL`, mais jamais silencieusement : la
 * suite e2e tronque des tables, et le développeur doit voir sur quelle base
 * avant que cela n'arrive. Aucune heuristique sur le nom de la base ici — en
 * intégration continue elle s'appelle `gebook_db` comme en développement (voir
 * `.gitlab-ci.yml`), un refus fondé sur le nom casserait la CI sans rien
 * prouver.
 */
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else if (process.env.DATABASE_URL) {
  try {
    const target = new URL(process.env.DATABASE_URL);
    console.warn(
      `[tests] TEST_DATABASE_URL non définie : la suite va écrire dans ` +
        `${target.hostname}:${target.port || '5432'}${target.pathname}. ` +
        `Définissez TEST_DATABASE_URL pour viser une base jetable.`,
    );
  } catch {
    // URL non analysable : `validateEnvironment` la refusera avec un message
    // bien plus précis que ce que l'on pourrait dire ici.
  }
}

// `validateEnvironment()` refuse `APP_DEBUG=true` quand `NODE_ENV=production`.
// On force `NODE_ENV=test` plus haut, donc ce refus ne s'appliquerait pas — mais
// un `.env` avec `APP_DEBUG=true` ferait sortir des traces d'exception dans les
// réponses HTTP, ce qui change ce que les tests observent. La suite doit tester
// le comportement de production, pas celui du mode débogage.
process.env.APP_DEBUG = 'false';

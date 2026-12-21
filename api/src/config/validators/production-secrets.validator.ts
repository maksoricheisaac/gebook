/**
 * Secrets dont une valeur de développement existe, et refus de démarrer avec
 * cette valeur en production.
 *
 * Les deux appartiennent au même fichier volontairement : la valeur par défaut
 * de développement n'est acceptable que parce qu'une règle en interdit l'usage
 * en production. Les séparer laisserait ajouter l'une sans l'autre, et c'est
 * exactement l'oubli que ce contrôle doit empêcher.
 *
 * `environment.ts` importe les constantes comme valeurs par défaut et appelle
 * `validateProductionSecrets` après validation de forme : la dépendance ne va
 * que dans ce sens.
 */

/**
 * Secret de développement, volontairement reconnaissable : il ne protège rien et
 * ne doit jamais servir ailleurs qu'en local ou en intégration continue.
 */
export const DEVELOPMENT_WEBHOOK_SECRET =
  'secret-de-developpement-gebook-a-remplacer';

/** Même logique que `DEVELOPMENT_WEBHOOK_SECRET`, pour le jeton de configuration initiale. */
export const DEVELOPMENT_SETUP_TOKEN =
  'jeton-de-developpement-gebook-a-remplacer';

/**
 * Même logique que `DEVELOPMENT_WEBHOOK_SECRET`, pour la clé de chiffrement des
 * identifiants de prestataire de paiement (`EncryptionService`). Doit rester une
 * clé AES-256 valide (32 octets hex) même en développement, faute de quoi le
 * chiffrement échouerait dès le premier enregistrement d'identifiants —
 * reconnaissable (`dead` répété) pour qu'elle ne soit jamais confondue avec une
 * vraie clé.
 */
export const DEVELOPMENT_ENCRYPTION_KEY = 'dead'.repeat(16);

/**
 * Même logique que `DEVELOPMENT_ENCRYPTION_KEY`, pour la clé de chiffrement
 * des secrets TOTP (`TOTP_ENCRYPTION_KEY`). Volontairement distincte de celle
 * des identifiants de paiement : les deux clés protègent des domaines sans
 * rapport, et la compromission de l'une ne doit pas livrer l'autre. Motif
 * reconnaissable différent (`beef` répété) pour qu'une inversion des deux
 * variables dans un `.env` saute aux yeux.
 */
export const DEVELOPMENT_TOTP_ENCRYPTION_KEY = 'beef'.repeat(16);

/**
 * Clé secrète de test publique documentée par Cloudflare pour Turnstile :
 * toujours acceptée par `siteverify`, jamais liée à un compte réel. Sert de
 * valeur par défaut en développement — même rôle que `DEVELOPMENT_WEBHOOK_SECRET`
 * — et de repère reconnaissable pour interdire le démarrage en production
 * avec cette valeur.
 */
export const DEVELOPMENT_TURNSTILE_SECRET_KEY =
  '1x0000000000000000000000000000000AA';

export interface ProductionSecretsFields {
  NODE_ENV: string;
  PAYMENT_WEBHOOK_SECRET: string;
  SETUP_TOKEN: string;
  CREDENTIALS_ENCRYPTION_KEY: string;
  TOTP_ENCRYPTION_KEY: string;
  TURNSTILE_SECRET_KEY: string;
}

/**
 * Un secret surveillé : la variable, la valeur de développement qu'elle ne doit
 * pas garder en production, et la conséquence concrète si elle la garde. La
 * conséquence fait partie du message : un refus de démarrage n'est actionnable
 * que si l'exploitant lit ce qu'il risquait.
 */
interface SurveilledSecret {
  key: keyof Omit<ProductionSecretsFields, 'NODE_ENV'>;
  developmentValue: string;
  /** Ce que l'on constate, au présent de l'indicatif, sans le nom de la variable. */
  observation: string;
  consequence: string;
}

const SURVEILLED_SECRETS: readonly SurveilledSecret[] = [
  {
    key: 'PAYMENT_WEBHOOK_SECRET',
    developmentValue: DEVELOPMENT_WEBHOOK_SECRET,
    observation: 'a gardé sa valeur de développement.',
    consequence:
      'Une notification de paiement pourrait alors être forgée par quiconque connaît le dépôt.',
  },
  {
    key: 'SETUP_TOKEN',
    developmentValue: DEVELOPMENT_SETUP_TOKEN,
    observation: 'a gardé sa valeur de développement.',
    consequence:
      'Quiconque connaît le dépôt pourrait alors créer le compte superadmin de la plateforme.',
  },
  {
    key: 'CREDENTIALS_ENCRYPTION_KEY',
    developmentValue: DEVELOPMENT_ENCRYPTION_KEY,
    observation: 'a gardé sa valeur de développement.',
    consequence:
      'Les identifiants de prestataire de paiement enregistrés depuis le Superadmin seraient ' +
      'alors déchiffrables par quiconque connaît le dépôt.',
  },
  {
    key: 'TOTP_ENCRYPTION_KEY',
    developmentValue: DEVELOPMENT_TOTP_ENCRYPTION_KEY,
    observation: 'a gardé sa valeur de développement.',
    consequence:
      'Quiconque connaît le dépôt pourrait alors déchiffrer les secrets TOTP de la base et ' +
      'générer des codes à six chiffres valides pour n’importe quel compte protégé, ' +
      'administrateurs compris.',
  },
  {
    key: 'TURNSTILE_SECRET_KEY',
    developmentValue: DEVELOPMENT_TURNSTILE_SECRET_KEY,
    observation: 'a gardé la clé de test publique de Cloudflare.',
    consequence:
      "L'inscription et la connexion ne seraient alors protégées par aucun CAPTCHA réel.",
  },
];

/**
 * Refuse le démarrage en production tant qu'un secret a gardé sa valeur de
 * développement. Hors production, chacune de ces valeurs est légitime : le
 * contrôle ne s'applique donc qu'à `NODE_ENV=production`.
 *
 * Aucune valeur lue dans l'environnement n'est recopiée dans le message : seul
 * le nom de la variable y figure, pour qu'un journal de démarrage ne publie
 * jamais un secret réel.
 */
export function validateProductionSecrets(
  environment: ProductionSecretsFields,
): void {
  if (environment.NODE_ENV !== 'production') {
    return;
  }

  for (const secret of SURVEILLED_SECRETS) {
    if (environment[secret.key] !== secret.developmentValue) {
      continue;
    }

    throw new Error(
      `Configuration refusée : ${secret.key} ${secret.observation} ` +
        secret.consequence,
    );
  }
}

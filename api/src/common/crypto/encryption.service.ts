import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

/**
 * Variables d'environnement portant une clé AES-256 utilisable ici. Un type
 * fermé plutôt qu'un `string` libre : une faute de frappe sur le nom de la
 * variable deviendrait sinon un `getOrThrow` qui n'échoue qu'à l'exécution,
 * au premier chiffrement, donc potentiellement en production.
 */
export type EncryptionKeyName =
  'CREDENTIALS_ENCRYPTION_KEY' | 'TOTP_ENCRYPTION_KEY';

const CREDENTIALS_KEY: EncryptionKeyName = 'CREDENTIALS_ENCRYPTION_KEY';

/** Clé des secrets TOTP — voir `TwoFactorService`. */
export const TOTP_KEY: EncryptionKeyName = 'TOTP_ENCRYPTION_KEY';

/**
 * Chiffrement au repos des identifiants de prestataire de paiement stockés
 * en base (`payment_provider_credentials`) — premier usage de chiffrement
 * applicatif dans ce code, sans précédent à réutiliser.
 *
 * AES-256-GCM : IV aléatoire par valeur (jamais réutilisé, condition de
 * sécurité du mode GCM), `authTag` conservé à côté du texte chiffré pour
 * détecter toute altération au déchiffrement plutôt que de renvoyer un
 * texte corrompu en silence. La clé elle-même reste hors base — voir
 * `CREDENTIALS_ENCRYPTION_KEY` (`environment.ts`), même traitement que
 * `PAYMENT_WEBHOOK_SECRET` : jamais journalisée, jamais renvoyée par une
 * route Superadmin.
 *
 * Depuis l'introduction du second facteur TOTP, le service sert deux
 * domaines aux clés distinctes : `encrypt()`/`decrypt()` restent liés aux
 * identifiants de paiement (aucun appelant existant à modifier), et
 * `encryptWith()`/`decryptWith()` permettent de désigner une autre variable
 * d'environnement — `TOTP_ENCRYPTION_KEY` pour les secrets TOTP. Un seul
 * algorithme, deux clés : compromettre l'une ne livre pas l'autre.
 */
@Injectable()
export class EncryptionService {
  constructor(private readonly config: ConfigService) {}

  encrypt(plaintext: string): string {
    return this.encryptWith(CREDENTIALS_KEY, plaintext);
  }

  decrypt(payload: string): string {
    return this.decryptWith(CREDENTIALS_KEY, payload);
  }

  /** Chiffre avec la clé portée par `configKey`, et non celle des paiements. */
  encryptWith(configKey: EncryptionKeyName, plaintext: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.key(configKey), iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return Buffer.concat([iv, authTag, ciphertext]).toString('base64');
  }

  /** Pendant de `encryptWith()` — la même `configKey` doit être fournie. */
  decryptWith(configKey: EncryptionKeyName, payload: string): string {
    const raw = Buffer.from(payload, 'base64');
    const iv = raw.subarray(0, IV_LENGTH);
    const authTag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const ciphertext = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

    const decipher = createDecipheriv(ALGORITHM, this.key(configKey), iv);
    decipher.setAuthTag(authTag);

    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  }

  private key(configKey: EncryptionKeyName): Buffer {
    const raw = this.config.getOrThrow<string>(configKey);
    // Hex (64 caractères) ou base64 (44 caractères, avec ou sans `=` final) —
    // les deux encodages usuels pour transmettre 32 octets dans une variable
    // d'environnement texte. `validateEnvironment()` garantit déjà l'une des
    // deux formes avant que ce code ne s'exécute.
    const key = /^[0-9a-fA-F]{64}$/.test(raw)
      ? Buffer.from(raw, 'hex')
      : Buffer.from(raw, 'base64');

    if (key.length !== KEY_LENGTH) {
      throw new Error(
        `${configKey} doit représenter exactement 32 octets (hex 64 caractères ou base64).`,
      );
    }

    return key;
  }
}

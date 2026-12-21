import { timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as OTPAuth from 'otpauth';
import { toDataURL } from 'qrcode';

/**
 * Paramètres TOTP. Ce sont ceux qu'imposent en pratique Google Authenticator,
 * Microsoft Authenticator, Aegis et 2FAS : SHA-1 sur 6 chiffres et une période
 * de 30 secondes. RFC 6238 autorise SHA-256/SHA-512 et 8 chiffres, mais une
 * partie de ces applications les ignore silencieusement et afficherait alors
 * des codes qui ne valident jamais — un échec impossible à diagnostiquer pour
 * l'utilisateur. La robustesse ne vient pas d'ici mais de la limitation des
 * tentatives et de l'anti-rejeu (`LoginThrottleService`, `lastAcceptedCounter`).
 */
const ALGORITHM = 'SHA1';
const DIGITS = 6;
const PERIOD_SECONDS = 30;

/**
 * Tolérance d'un intervalle de part et d'autre de l'instant courant, soit une
 * fenêtre de 90 secondes au total. Couvre la dérive d'horloge habituelle d'un
 * téléphone et le temps de recopie d'un code affiché en fin de période, sans
 * élargir inutilement la surface de devinette.
 */
const VERIFICATION_WINDOW = 1;

/** 20 octets (160 bits), la taille recommandée par la RFC 4226 §4 pour HMAC-SHA1. */
const SECRET_BYTES = 20;

export interface TotpEnrollment {
  /** Secret en base32, tel qu'il sera stocké chiffré puis relu pour vérifier. */
  secret: string;
  /** URI `otpauth://` à encoder dans le QR Code — contient le secret. */
  uri: string;
}

/**
 * Mécanique TOTP pure (RFC 6238), sans aucun accès à la base.
 *
 * Isolée de `TwoFactorService` pour une raison précise : ce qui relève de la
 * norme (génération du secret, construction de l'URI, vérification d'un code,
 * numéro d'intervalle) se teste sur des vecteurs connus et à horloge figée,
 * sans Prisma ni chiffrement. Ce qui relève du cycle de vie d'un compte
 * (enrôlement, confirmation, désactivation) vit à côté.
 *
 * Repose sur `otpauth`, bibliothèque maintenue et conforme RFC 6238/4226 —
 * jamais sur une implémentation HMAC maison.
 */
@Injectable()
export class TotpService {
  constructor(private readonly config: ConfigService) {}

  /**
   * Nouveau secret aléatoire et son URI d'enrôlement. `OTPAuth.Secret` tire
   * ses octets de `crypto.randomBytes` : c'est la seule source acceptable ici,
   * un `Math.random()` rendrait tous les secrets prédictibles.
   */
  generate(email: string): TotpEnrollment {
    const secret = new OTPAuth.Secret({ size: SECRET_BYTES });
    const totp = this.build(secret.base32, email);

    return { secret: secret.base32, uri: totp.toString() };
  }

  /**
   * QR Code de l'URI, en image PNG encodée en data URI.
   *
   * Rendu côté serveur plutôt que par une bibliothèque front : le secret
   * traverse déjà la réponse d'enrôlement (inévitable — il faut bien le
   * transmettre au téléphone), autant ne pas l'ajouter à l'inventaire des
   * dépendances JavaScript exécutées dans le navigateur. `marge = 1` au lieu
   * du défaut 4 : la carte d'enrôlement fournit déjà son propre espacement.
   */
  qrCodeDataUrl(uri: string): Promise<string> {
    return toDataURL(uri, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
  }

  /**
   * Vérifie un code pour ce secret et renvoie le numéro d'intervalle accepté,
   * ou `null` si le code est invalide ou expiré.
   *
   * Renvoie le compteur plutôt qu'un booléen : l'appelant doit le comparer au
   * dernier intervalle déjà accepté pour refuser un rejeu, ce qu'un simple
   * `true` ne permettrait pas. `validate()` d'`otpauth` compare les chiffres
   * un à un ; la comparaison à temps constant est appliquée en plus ci-dessous
   * sur le code attendu de l'intervalle retenu, pour que le temps de réponse
   * ne distingue pas « premier chiffre faux » de « dernier chiffre faux ».
   */
  verify(secret: string, email: string, code: string): number | null {
    const normalized = normalizeCode(code);
    if (!/^\d{6}$/.test(normalized)) {
      return null;
    }

    const totp = this.build(secret, email);
    const delta = totp.validate({
      token: normalized,
      window: VERIFICATION_WINDOW,
    });

    if (delta === null) {
      return null;
    }

    const counter = this.counterAt(Date.now()) + delta;
    const expected = totp.generate({
      timestamp: counter * PERIOD_SECONDS * 1000,
    });

    const provided = Buffer.from(normalized, 'utf8');
    const reference = Buffer.from(expected, 'utf8');
    if (
      provided.length !== reference.length ||
      !timingSafeEqual(provided, reference)
    ) {
      return null;
    }

    return counter;
  }

  /** Numéro d'intervalle TOTP correspondant à un instant donné (ms Unix). */
  counterAt(timestampMs: number): number {
    return Math.floor(timestampMs / 1000 / PERIOD_SECONDS);
  }

  private build(secret: string, email: string): OTPAuth.TOTP {
    return new OTPAuth.TOTP({
      // Ce qu'affiche l'application d'authentification sous le code. Le nom de
      // la plateforme est volontairement fixe : il identifie GeBook, pas le
      // tenant: un même compte peut appartenir à plusieurs espaces.
      issuer: this.issuer(),
      label: email,
      algorithm: ALGORITHM,
      digits: DIGITS,
      period: PERIOD_SECONDS,
      secret: OTPAuth.Secret.fromBase32(secret),
    });
  }

  /**
   * Distingue les entrées de plusieurs environnements dans la même application
   * d'authentification : sans cela, le compte de recette et celui de
   * production s'affichent sous un libellé identique, et rien n'empêche de
   * saisir le code de l'un en croyant répondre à l'autre.
   */
  private issuer(): string {
    const environment = this.config.get<string>('NODE_ENV');
    return environment === 'production' ? 'GeBook' : `GeBook (${environment})`;
  }
}

/**
 * Retire les espaces que les applications d'authentification insèrent à
 * l'affichage ("123 456") et que l'utilisateur recopie tels quels — même
 * normalisation que `LoginOtpService`, avant toute comparaison.
 */
function normalizeCode(code: string): string {
  return code.replace(/\s+/g, '');
}

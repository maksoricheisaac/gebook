import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/** Dix codes, comme l'exige le brief — assez pour tenir jusqu'au remplacement d'un téléphone. */
const RECOVERY_CODE_COUNT = 10;

/**
 * 10 octets (80 bits) par code, rendus en base32 sans caractères ambigus : un
 * code de récupération doit résister à une devinette hors ligne, contrairement
 * à un code TOTP à six chiffres qui, lui, n'est protégé que par sa durée de vie
 * de 30 secondes. 80 bits placent la force brute hors de portée même sans
 * limitation de tentatives — laquelle s'applique tout de même.
 */
const CODE_BYTES = 10;

/**
 * Alphabet volontairement privé de `0`, `1`, `O`, `I` et `L` : ces codes sont
 * recopiés à la main depuis un papier ou une capture d'écran, souvent des mois
 * plus tard, et la confusion entre un zéro et un O est la première cause de
 * saisie ratée.
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface RecoveryCodeStatus {
  total: number;
  remaining: number;
}

/**
 * Codes de récupération à usage unique, remis une seule fois à l'activation du
 * second facteur.
 *
 * Même principe que les mots de passe et que `LoginOtp` : seul le hachage
 * SHA-256 est stocké, jamais le code. Personne ne peut les relire, ni un
 * administrateur de la base, ni une route de l'API — la seule occasion de les
 * voir est l'écran qui suit immédiatement leur génération.
 *
 * SHA-256 nu, et non argon2 comme pour les mots de passe : un code de 80 bits
 * tiré aléatoirement n'a pas besoin d'un hachage lent, dont le rôle est de
 * ralentir l'attaque par dictionnaire d'un secret choisi par un humain. Ici il
 * n'y a pas de dictionnaire possible.
 */
@Injectable()
export class RecoveryCodeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Remplace l'intégralité des codes du compte et renvoie les nouveaux **en
   * clair, une seule et unique fois** — l'appelant les transmet à
   * l'utilisateur puis les oublie.
   *
   * La suppression et l'insertion sont dans la même transaction : une
   * régénération ne doit jamais laisser un compte momentanément sans aucun
   * code valide, ni cumuler anciens et nouveaux (le brief exige l'invalidation
   * des anciens).
   */
  async replaceAll(userId: string): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
      generateCode(),
    );

    await this.prisma.$transaction([
      this.prisma.twoFactorRecoveryCode.deleteMany({ where: { userId } }),
      this.prisma.twoFactorRecoveryCode.createMany({
        // `normalizeCode` avant hachage, comme à la vérification : le tiret du
        // format `XXXXX-XXXXX` est purement cosmétique, et le hacher ici
        // rendrait tous les codes invérifiables (`consume()` normalise, lui).
        data: codes.map((code) => ({
          userId,
          codeHash: hashCode(normalizeCode(code)),
        })),
      }),
    ]);

    return codes;
  }

  /**
   * Consomme un code de récupération, s'il correspond à un code non encore
   * utilisé de ce compte.
   *
   * La consommation passe par un `updateMany` conditionné à `usedAt: null`
   * plutôt que par une lecture suivie d'une écriture : deux requêtes
   * simultanées portant le même code ne peuvent pas réussir toutes les deux,
   * c'est la base qui tranche. `count === 1` est donc la preuve que ce code
   * n'avait jamais servi — la condition « chaque code ne fonctionne qu'une
   * fois » ne repose pas sur l'ordre d'exécution côté application.
   *
   * La recherche se fait par égalité SQL sur le hachage, non par comparaison à
   * temps constant comme pour les codes e-mail : l'index sur `code_hash`
   * divulgue de toute façon un temps de réponse variable, et un code de 80 bits
   * tiré aléatoirement ne se devine pas à la microseconde près. Ce qui le
   * protège est son entropie, pas le temps de comparaison.
   */
  async consume(userId: string, code: string): Promise<boolean> {
    const candidate = normalizeCode(code);
    if (candidate.length === 0) {
      return false;
    }

    const { count } = await this.prisma.twoFactorRecoveryCode.updateMany({
      where: { userId, codeHash: hashCode(candidate), usedAt: null },
      data: { usedAt: new Date() },
    });

    return count === 1;
  }

  /**
   * Combien de codes restent utilisables, pour l'affichage de l'état de
   * sécurité du compte. Ne révèle aucun code, seulement leur nombre.
   */
  async status(userId: string): Promise<RecoveryCodeStatus> {
    const [total, used] = await Promise.all([
      this.prisma.twoFactorRecoveryCode.count({ where: { userId } }),
      this.prisma.twoFactorRecoveryCode.count({
        where: { userId, usedAt: { not: null } },
      }),
    ]);

    return { total, remaining: total - used };
  }

  /** Après une désactivation ou une réinitialisation : plus aucun code ne doit survivre. */
  async destroyAllForUser(userId: string): Promise<void> {
    await this.prisma.twoFactorRecoveryCode.deleteMany({ where: { userId } });
  }
}

/**
 * Un code au format `XXXXX-XXXXX`, lisible et recopiable. Le tiret est
 * cosmétique : `normalizeCode()` le retire avant tout hachage, de sorte qu'une
 * saisie avec ou sans tiret, en minuscules ou en majuscules, désigne le même
 * code.
 */
function generateCode(): string {
  const bytes = randomBytes(CODE_BYTES);
  const letters = Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]);
  return `${letters.slice(0, 5).join('')}-${letters.slice(5).join('')}`;
}

/** Tolère tiret, espaces et minuscules : seuls les caractères utiles sont comparés. */
function normalizeCode(code: string): string {
  return code.replace(/[\s-]+/g, '').toUpperCase();
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

/**
 * Exporté pour les tests seuls : ils doivent pouvoir vérifier qu'un code donné
 * correspond bien à une ligne en base sans redéfinir la fonction de hachage,
 * ce qui ferait passer le test même si l'implémentation changeait.
 */
export const __testing = { hashCode, normalizeCode };

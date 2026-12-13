/**
 * Réinitialisation administrative du second facteur d'un compte — procédure de
 * récupération en cas de perte du téléphone (brief §2.4).
 *
 * Usage, en développement :
 *   pnpm 2fa:reset -- personne@exemple.test
 *   pnpm 2fa:reset -- personne@exemple.test --raison "Téléphone volé, ticket #1842"
 *
 * En production, depuis le conteneur de l'API, sur le code déjà compilé — la
 * commande vit sous `src/` précisément pour cela : `ts-node` et les dépendances
 * de développement ne sont pas installés sur l'image de production.
 *   node -r ./scripts/register-dist-paths.cjs \\
 *     dist/commands/two-factor-reset.js personne@exemple.test \\
 *     --raison "Téléphone volé, ticket #1842"
 *
 * Rangée dans `src/commands/` et non dans le module `auth` : elle amorce
 * l'application entière, donc importe `AppModule`, qui importe `AuthModule`.
 * Sous `src/modules/auth/`, cela formait un cycle `app.module <-> auth` que
 * `pnpm lint:arch` refuse — à juste titre : un point d'entrée n'appartient pas
 * au module dont il se sert.
 *
 * Pourquoi une commande et non une route d'administration : une route de
 * réinitialisation, même réservée aux administrateurs, serait exactement la
 * porte dérobée que le second facteur est censé fermer — compromettre un seul
 * compte administrateur suffirait à désarmer le TOTP de tous les autres, et
 * l'obligation faite aux administrateurs deviendrait une protection
 * circulaire. Exécuter une commande exige un accès au serveur, qui ne s'obtient
 * pas en volant une session.
 *
 * Ce que la commande fait, via `TwoFactorService.resetForUser()` — la même
 * logique que l'application, jamais du SQL parallèle qui divergerait :
 *   - supprime le secret TOTP, les codes de récupération et les étapes de
 *     connexion en attente ;
 *   - révoque **toutes** les sessions du compte ;
 *   - inscrit l'opération dans `activity_logs`, avec la raison fournie.
 *
 * Après exécution, le compte repart d'un enrôlement vierge. Pour un
 * administrateur, cela signifie qu'il sera bloqué devant `/admin/securite`
 * jusqu'à reconfiguration — c'est précisément l'effet recherché : la
 * réinitialisation rouvre la porte de la configuration, pas celle de
 * l'administration.
 */
import { randomUUID } from 'node:crypto';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { TwoFactorService } from '../modules/auth/two-factor.service';

/**
 * Une instance de `ConsoleLogger`, et non le `Logger` global : l'application
 * est amorcée avec `logger: false` (voir plus bas), ce qui coupe le logger
 * global — un `new Logger(...)` n'afficherait alors plus rien, et l'opérateur
 * n'aurait aucune confirmation de ce qui vient de se passer. Une instance porte
 * ses propres niveaux et écrit indépendamment de ce réglage.
 */
const logger = new ConsoleLogger('two-factor:reset');

interface Options {
  email: string;
  reason: string;
}

function parseArguments(argv: string[]): Options {
  const args = argv.slice(2);
  const email = args.find((value) => !value.startsWith('--'));

  if (!email) {
    throw new Error(
      'Adresse e-mail manquante. Usage : pnpm 2fa:reset -- personne@exemple.test [--raison "..."]',
    );
  }

  const reasonIndex = args.findIndex(
    (value) => value === '--raison' || value === '--reason',
  );
  const reason =
    reasonIndex >= 0 ? (args[reasonIndex + 1] ?? '') : 'Non précisée';

  return { email: email.trim().toLowerCase(), reason: reason.trim() };
}

async function main(): Promise<void> {
  const { email, reason } = parseArguments(process.argv);

  // `logger: false` : amorcer l'application entière pour une commande ponctuelle
  // inonderait la sortie des journaux de démarrage de chaque module, et la
  // seule chose qui doit être lisible ici est le résultat de l'opération.
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const prisma = app.get(PrismaService);
    const twoFactor = app.get(TwoFactorService);

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, firstName: true },
    });

    if (!user) {
      // Pas d'anti-énumération ici, contrairement aux routes publiques :
      // l'opérateur a déjà un accès au serveur, lui cacher qu'il s'est trompé
      // d'adresse ne protégerait rien et le ferait croire à une réussite.
      throw new Error(`Aucun compte ne correspond à « ${email} ».`);
    }

    const had = await twoFactor.isEnabled(user.id);

    await twoFactor.resetForUser(user.id);

    // Journalisé par INSERT brut, comme `AuthService.logActivity()` : voir son
    // commentaire — un `.create()` exigerait un contexte RLS que cette
    // commande n'ouvre pas.
    await prisma.$executeRaw`
      INSERT INTO activity_logs (id, user_id, action, ip_address, created_at)
      VALUES (${randomUUID()}::uuid, ${user.id}::uuid, ${'auth.2fa.admin_reset'}, ${`cli:${reason}`}, now())
    `;

    logger.log(
      `Second facteur réinitialisé pour ${user.email} ` +
        `(${had ? 'protection active avant l’opération' : 'aucune protection active avant l’opération'}). ` +
        `Raison : ${reason}. Toutes ses sessions ont été révoquées.`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

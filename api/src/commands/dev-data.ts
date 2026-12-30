/**
 * Jeu de données de développement — comptes, espaces, auteurs et catalogue
 * nécessaires pour éprouver l'application en local.
 *
 * Usage :
 *   pnpm db:dev-data            # crée ou met à jour le jeu de données
 *   pnpm db:dev-data -- --reset # supprime exactement ce que cette commande a créé
 *
 * ---------------------------------------------------------------------------
 * Pourquoi cette commande existe, et pourquoi elle n'est pas dans `seed.ts`
 * ---------------------------------------------------------------------------
 *
 * `prisma/seed.ts` pose les données de référence de la plateforme (rôles,
 * catégories, prestataires, réglages) et rien d'autre. Il est rejoué à chaque
 * déploiement, production comprise : il n'a donc pas le droit de créer un
 * tenant, un auteur ou une œuvre. Un tenant de démonstration semé par le seed
 * a déjà existé dans ce dépôt, et il a fallu une migration entière pour le
 * retirer d'une base de production (`20260906010000_remove_seed_demo_tenant`,
 * à lire avant toute envie de ramener ces données dans le seed).
 *
 * Mais sans catalogue, rien ne se vérifie en local : pas de page d'accueil,
 * pas de fiche livre, pas de panier, donc pas de tunnel d'achat ni de
 * bibliothèque. D'où cette commande : la même frontière que le seed, de
 * l'autre côté. Elle est explicite, elle n'est jamais appelée par un
 * déploiement, et elle refuse de s'exécuter en production.
 *
 * ---------------------------------------------------------------------------
 * Ce qu'elle ne fait pas, volontairement
 * ---------------------------------------------------------------------------
 *
 * Aucune commande, aucun paiement, aucune ligne de bibliothèque. Ces lignes-là
 * doivent naître du parcours réel — panier, commande, prestataire, webhook —
 * parce que c'est précisément ce parcours qu'il s'agit d'éprouver. Les poser
 * d'autorité en base reviendrait à mettre la réponse dans l'énoncé : une
 * bibliothèque remplie par cette commande ne prouverait rien sur le droit
 * d'accès qui aurait dû l'y mettre.
 *
 * Aucun compte administrateur non plus. Le premier superadmin se crée par la
 * route `POST /setup`, protégée par `SETUP_TOKEN` : c'est le chemin réel, et
 * le doubler ici en ferait une porte dérobée de plus à maintenir.
 *
 * ---------------------------------------------------------------------------
 * Garde-fous
 * ---------------------------------------------------------------------------
 *
 * - Refus pur et simple si `NODE_ENV=production`. C'est le seul refus.
 * - Avertissement si le stockage actif n'est pas le disque local : voir
 *   `warnOnRemoteStorage()`, qui dit où les fichiers partent et pourquoi ils
 *   y resteront.
 * - Tous les identifiants créés portent le préfixe `de700000-0000-7000-8000-`
 *   (`DEV_ID_PREFIX`), et toutes les adresses sont en `.test` : `--reset` sait
 *   donc exactement quoi supprimer, et ne supprime rien d'autre.
 * - `--reset` ne force rien : si des commandes existent sur ce catalogue, les
 *   contraintes `ON DELETE RESTRICT` refusent la suppression et la commande
 *   s'arrête en l'expliquant, plutôt que d'effacer un historique de vente.
 *
 * Le contexte RLS utilisé est `SYSTEM_CONTEXT` — même autorité qu'un
 * traitement système de confiance. C'est le cas ici : exécuter cette commande
 * suppose un accès au serveur, qui ne s'obtient pas en volant une session.
 */
import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import * as argon2 from 'argon2';
import { ContentLocale, Prisma } from '@prisma-client';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_CONTEXT } from '../prisma/rls-context';
import {
  STORAGE_DRIVER,
  type StorageDriver,
} from '../modules/files/storage-driver';
import { buildDevPdf, renderCover, renderPortrait } from './dev-data.assets';
import {
  DEFAULT_DEV_PASSWORD,
  DEV_AUTHORS,
  DEV_TENANTS,
  DEV_USERS,
  DEV_WORKS,
} from './dev-data.fixtures';

const logger = new ConsoleLogger('db:dev-data');

/** Date de publication de référence, pour un tri `publishedAt` reproductible. */
const PUBLICATION_ORIGIN = new Date('2026-01-15T09:00:00Z');

function assertNotProduction(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Refus : cette commande ne pose que des données de développement et ' +
        'ne doit jamais s’exécuter sur une installation de production.',
    );
  }
}

/**
 * Un poste de développement peut parfaitement pointer, par son `.env`, vers un
 * stockage distant — c'est le cas par défaut dans ce dépôt
 * (`STORAGE_DRIVER=r2`), et c'est un choix légitime : l'API locale lit alors
 * ce même stockage, et le jeu de données y est visible tout de suite.
 *
 * Deux choses méritent quand même d'être dites avant d'écrire : où les
 * fichiers partent, et qu'ils y resteront. Le pilote R2 n'expose aucune
 * suppression, et `--reset` efface les lignes en base, jamais les objets. Si
 * ce bucket est partagé avec un autre environnement, c'est le moment de le
 * savoir — mais c'est une information, pas un refus : seul `NODE_ENV` décide
 * si cette commande a le droit de s'exécuter.
 */
function warnOnRemoteStorage(config: ConfigService): void {
  const driver = config.get<string>('STORAGE_DRIVER') ?? 'local';
  if (driver === 'local') {
    return;
  }

  logger.warn(
    `STORAGE_DRIVER vaut « ${driver} » : les couvertures, les portraits et ` +
      'les PDF fabriqués par cette commande partent dans le stockage distant ' +
      'configuré, et rien ne les en retirera — ni `--reset`, qui ne touche ' +
      'qu’à la base, ni le pilote lui-même, qui n’a pas de suppression. ' +
      'Posez STORAGE_DRIVER=local si vous préférez les garder sur le disque.',
  );
}

/**
 * Supprime ce que la commande a créé, et rien d'autre : chaque suppression
 * porte sur une liste d'identifiants connue, jamais sur un filtre large.
 */
async function reset(prisma: PrismaService): Promise<void> {
  const workIds = DEV_WORKS.map((work) => work.id);
  const authorIds = DEV_AUTHORS.map((author) => author.id);
  const tenantIds = DEV_TENANTS.map((tenant) => tenant.id);
  const userIds = DEV_USERS.map((user) => user.id);

  await prisma.withRlsContext(SYSTEM_CONTEXT, async (tx) => {
    // `work_formats`, `work_files`, `work_preview_pages` et les traductions
    // partent en cascade depuis `works` ; `tenant_members`,
    // `tenant_settings`, `tenant_terms_acceptance` et `commission_rules`
    // depuis `tenants` ; `user_roles` et `sessions` depuis `users`.
    const works = await tx.work.deleteMany({ where: { id: { in: workIds } } });
    const authors = await tx.author.deleteMany({
      where: { id: { in: authorIds } },
    });
    const tenants = await tx.tenant.deleteMany({
      where: { id: { in: tenantIds } },
    });
    const users = await tx.user.deleteMany({ where: { id: { in: userIds } } });

    logger.log(
      `Supprimé : ${works.count} œuvre(s), ${authors.count} auteur(s), ` +
        `${tenants.count} espace(s), ${users.count} compte(s).`,
    );
  });

  logger.warn(
    'Les fichiers déposés sous `api/storage/` ne sont pas supprimés : le ' +
      'pilote de stockage n’expose pas de suppression. En local, ' +
      '`rm -rf api/storage` fait le ménage.',
  );
}

async function main(): Promise<void> {
  assertNotProduction();

  const shouldReset = process.argv.slice(2).includes('--reset');
  const password = process.env.DEV_DATA_PASSWORD ?? DEFAULT_DEV_PASSWORD;

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const prisma = app.get(PrismaService);
    const storage = app.get<StorageDriver>(STORAGE_DRIVER);

    if (shouldReset) {
      await reset(prisma);
      return;
    }

    warnOnRemoteStorage(app.get(ConfigService));

    // ---------------------------------------------------------------------
    // Pré-requis : le seed de référence doit être passé.
    // ---------------------------------------------------------------------
    const roles = await prisma.role.findMany({
      where: { name: { in: ['reader', 'admin'] } },
      select: { id: true, name: true },
    });
    const roleIdByName = new Map(roles.map((role) => [role.name, role.id]));
    const missingRole = ['reader', 'admin'].find(
      (name) => !roleIdByName.has(name),
    );
    if (missingRole) {
      throw new Error(
        `Le rôle « ${missingRole} » est absent : exécutez \`pnpm db:seed\` avant cette commande.`,
      );
    }

    const categories = await prisma.category.findMany({
      where: { deletedAt: null },
      select: { id: true, slug: true },
    });
    const categoryIdBySlug = new Map(
      categories.map((category) => [category.slug, category.id]),
    );
    const missingCategory = DEV_WORKS.find(
      (work) => !categoryIdBySlug.has(work.categorySlug),
    );
    if (missingCategory) {
      throw new Error(
        `La catégorie « ${missingCategory.categorySlug} » est absente : ` +
          'exécutez `pnpm db:seed` avant cette commande.',
      );
    }

    // ---------------------------------------------------------------------
    // Comptes
    // ---------------------------------------------------------------------
    //
    // `emailVerifiedAt` est posé à la création : sans adresse confirmée,
    // `AuthService.login()` refuse la connexion et renvoie un lien par e-mail
    // que personne ne recevra en local. Ce n'est pas un contournement du
    // contrôle — c'est l'état dans lequel se trouve un compte qui a cliqué
    // son lien, reproduit sans serveur SMTP. Le second facteur par code
    // e-mail, lui, n'est pas contourné : voir la note finale.
    const passwordHash = await argon2.hash(password);

    for (const user of DEV_USERS) {
      await prisma.user.upsert({
        where: { id: user.id },
        update: {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone,
        },
        create: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone,
          passwordHash,
          status: 'active',
          emailVerifiedAt: new Date(),
          userRoles: { create: { roleId: roleIdByName.get(user.role)! } },
        },
      });
    }

    const userIdByEmail = new Map(
      DEV_USERS.map((user) => [user.email, user.id]),
    );

    // ---------------------------------------------------------------------
    // Espaces — mêmes écritures que `TenantsService.create()`
    // ---------------------------------------------------------------------
    for (const tenant of DEV_TENANTS) {
      const ownerId = userIdByEmail.get(tenant.ownerEmail)!;

      await prisma.withRlsContext(SYSTEM_CONTEXT, async (tx) => {
        await tx.tenant.upsert({
          where: { id: tenant.id },
          update: { name: tenant.name, description: tenant.description },
          create: {
            id: tenant.id,
            slug: tenant.slug,
            name: tenant.name,
            type: tenant.type,
            description: tenant.description,
            status: 'active',
            createdBy: ownerId,
          },
        });

        await tx.tenantMember.upsert({
          where: { tenantId_userId: { tenantId: tenant.id, userId: ownerId } },
          update: { role: 'owner', status: 'active' },
          create: {
            tenantId: tenant.id,
            userId: ownerId,
            role: 'owner',
            status: 'active',
          },
        });

        // Acceptation des conditions en vigueur, comme à la création réelle
        // d'un espace. Si aucune version n'est publiée pour ce type, on ne
        // fabrique pas une acceptation d'un texte qui n'existe pas.
        const terms = await tx.distributionTerms.findFirst({
          where: { tenantType: tenant.type, isActive: true },
          orderBy: { version: 'desc' },
          select: { id: true },
        });
        if (terms) {
          const already = await tx.tenantTermsAcceptance.findFirst({
            where: { tenantId: tenant.id, userId: ownerId, termsId: terms.id },
            select: { id: true },
          });
          if (!already) {
            await tx.tenantTermsAcceptance.create({
              data: {
                tenantId: tenant.id,
                userId: ownerId,
                termsId: terms.id,
                ipAddress: null,
              },
            });
          }
        }
      });
    }

    const tenantIdBySlug = new Map(
      DEV_TENANTS.map((tenant) => [tenant.slug, tenant.id]),
    );

    // ---------------------------------------------------------------------
    // Auteurs
    // ---------------------------------------------------------------------
    for (const [index, author] of DEV_AUTHORS.entries()) {
      const existing = await prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.author.findUnique({
          where: { id: author.id },
          select: { id: true, photoPath: true },
        }),
      );

      // Le portrait n'est fabriqué qu'une fois : le pilote de stockage tire un
      // nom aléatoire à chaque dépôt, régénérer à chaque exécution laisserait
      // un fichier orphelin de plus sur le disque.
      let photoPath = existing?.photoPath ?? null;
      if (!photoPath) {
        const stored = await storage.storePublic(
          await renderPortrait(author.penName, index),
          'authors',
          'webp',
        );
        photoPath = stored.storagePath;
      }

      await prisma.withRlsContext(SYSTEM_CONTEXT, async (tx) => {
        await tx.author.upsert({
          where: { id: author.id },
          update: {
            penName: author.penName,
            shortBiography: author.shortBiography,
            biography: author.biography,
            photoPath,
            status: author.status,
            // Rejouer la commande remet un jeu de données propre : une fiche
            // supprimée en recette redevient visible.
            deletedAt: null,
          },
          create: {
            id: author.id,
            tenantId: tenantIdBySlug.get(author.tenantSlug)!,
            userId: author.userEmail
              ? userIdByEmail.get(author.userEmail)!
              : null,
            penName: author.penName,
            slug: author.slug,
            shortBiography: author.shortBiography,
            biography: author.biography,
            photoPath,
            country: author.country,
            city: author.city,
            status: author.status,
          },
        });

        // Ligne `fr` : c'est elle que lit l'API depuis la phase
        // « bilinguisme », les colonnes de `authors` n'en sont plus que la
        // source de transition.
        await tx.authorTranslation.upsert({
          where: {
            authorId_locale: {
              authorId: author.id,
              locale: ContentLocale.fr,
            },
          },
          update: {
            biography: author.biography,
            shortBiography: author.shortBiography,
          },
          create: {
            authorId: author.id,
            locale: ContentLocale.fr,
            biography: author.biography,
            shortBiography: author.shortBiography,
          },
        });
      });
    }

    const authorBySlug = new Map(
      DEV_AUTHORS.map((author) => [author.slug, author]),
    );

    // ---------------------------------------------------------------------
    // Œuvres, formats et fichiers
    // ---------------------------------------------------------------------
    let coveredWorks = 0;
    let storedFiles = 0;

    for (const [index, work] of DEV_WORKS.entries()) {
      const author = authorBySlug.get(work.authorSlug)!;
      const tenantId = tenantIdBySlug.get(author.tenantSlug)!;

      const existing = await prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.work.findUnique({
          where: { id: work.id },
          select: { id: true, coverPath: true },
        }),
      );

      let coverPath = existing?.coverPath ?? null;
      if (!coverPath) {
        const stored = await storage.storePublic(
          await renderCover(work.title, author.penName, index),
          'covers',
          'webp',
        );
        coverPath = stored.storagePath;
        coveredWorks += 1;
      }

      // Une date de publication distincte par ouvrage : sans elle, le tri
      // « Nouveautés » n'ordonne rien et la pagination n'est pas stable.
      const publishedAt =
        work.status === 'published'
          ? new Date(PUBLICATION_ORIGIN.getTime() - index * 86_400_000)
          : null;

      await prisma.withRlsContext(SYSTEM_CONTEXT, async (tx) => {
        await tx.work.upsert({
          where: { id: work.id },
          update: {
            title: work.title,
            subtitle: work.subtitle,
            shortDescription: work.shortDescription,
            description: work.description,
            coverPath,
            status: work.status,
            visibility: work.visibility,
            featured: work.featuredRank !== null,
            featuredRank: work.featuredRank,
            publishedAt,
            deletedAt: null,
          },
          create: {
            id: work.id,
            tenantId,
            authorId: author.id,
            categoryId: categoryIdBySlug.get(work.categorySlug)!,
            title: work.title,
            subtitle: work.subtitle,
            slug: work.slug,
            shortDescription: work.shortDescription,
            description: work.description,
            coverPath,
            language: 'Français',
            pageCount: work.pageCount,
            publicationYear: work.publicationYear,
            status: work.status,
            visibility: work.visibility,
            featured: work.featuredRank !== null,
            featuredRank: work.featuredRank,
            publishedAt,
          },
        });

        // Sans ligne `fr`, la recherche plein texte du catalogue ne trouve
        // rien : `WorksService.buildFilters()` n'interroge que les
        // traductions, jamais `works.title`.
        await tx.workTranslation.upsert({
          where: {
            workId_locale: { workId: work.id, locale: ContentLocale.fr },
          },
          update: {
            title: work.title,
            subtitle: work.subtitle,
            shortDescription: work.shortDescription,
            description: work.description,
          },
          create: {
            workId: work.id,
            locale: ContentLocale.fr,
            title: work.title,
            subtitle: work.subtitle,
            shortDescription: work.shortDescription,
            description: work.description,
          },
        });

        for (const format of work.formats) {
          await tx.workFormat.upsert({
            where: { id: format.id },
            update: {
              label: format.label,
              price: new Prisma.Decimal(format.price),
              stockQuantity: format.stockQuantity,
              unlimitedStock: format.unlimitedStock,
              isAvailable: true,
              deletedAt: null,
            },
            create: {
              id: format.id,
              workId: work.id,
              formatType: format.formatType,
              label: format.label,
              price: new Prisma.Decimal(format.price),
              currency: 'XAF',
              stockQuantity: format.stockQuantity,
              unlimitedStock: format.unlimitedStock,
              isAvailable: true,
              deliveryType: format.deliveryType,
            },
          });
        }
      });

      // Fichiers des formats numériques, déposés hors transaction (écriture
      // disque) puis rattachés. Un format qui a déjà un fichier actif n'en
      // reçoit pas un second.
      for (const format of work.formats) {
        if (format.pdfPages === null) continue;

        const hasFile = await prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
          tx.workFile.findFirst({
            where: {
              workFormatId: format.id,
              fileType: 'full',
              isActive: true,
            },
            select: { id: true },
          }),
        );
        if (hasFile) continue;

        const stored = await storage.storePrivate(
          buildDevPdf(work.title, author.penName, format.pdfPages),
          `works/${work.id}`,
          'pdf',
        );

        await prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
          tx.workFile.create({
            data: {
              workFormatId: format.id,
              fileType: 'full',
              originalName: `${work.slug}.pdf`,
              storedName: stored.storedName,
              storagePath: stored.storagePath,
              mimeType: 'application/pdf',
              fileSize: stored.size,
              checksum: stored.checksum,
              isActive: true,
            },
          }),
        );
        storedFiles += 1;
      }
    }

    report(password, coveredWorks, storedFiles);
  } finally {
    await app.close();
  }
}

function report(
  password: string,
  coveredWorks: number,
  storedFiles: number,
): void {
  const published = DEV_WORKS.filter(
    (work) => work.status === 'published' && work.visibility === 'public',
  ).length;

  logger.log(
    `Jeu de données posé : ${DEV_USERS.length} comptes, ${DEV_TENANTS.length} espaces, ` +
      `${DEV_AUTHORS.length} auteurs, ${DEV_WORKS.length} œuvres ` +
      `(dont ${published} au catalogue public). ` +
      `${coveredWorks} couverture(s) et ${storedFiles} fichier(s) PDF déposés cette fois-ci.`,
  );

  for (const user of DEV_USERS) {
    const role =
      user.role === 'admin' ? ' (administrateur de la plateforme)' : '';
    logger.log(`  ${user.email}${role} — mot de passe : ${password}`);
  }

  logger.warn(
    'Pour se connecter, un serveur SMTP joignable est nécessaire : la ' +
      'connexion exige un code à usage unique envoyé par e-mail ' +
      '(`AuthService.login()`), et cette commande ne contourne pas ce ' +
      'contrôle. En local, un collecteur de courrier suffit — par exemple ' +
      '`docker run -p 1025:1025 -p 8025:8025 axllent/mailpit`, avec ' +
      'SMTP_HOST=127.0.0.1, SMTP_PORT=1025 et des SMTP_USER/SMTP_PASSWORD ' +
      'quelconques ; les codes arrivent alors sur http://localhost:8025.',
  );

  logger.log(
    'Aucune commande, aucun paiement, aucune ligne de bibliothèque n’a été ' +
      'créée : ces lignes doivent naître du parcours d’achat réel.',
  );
}

main().catch((error: unknown) => {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === 'P2003' || error.code === 'P2014')
  ) {
    logger.error(
      'Suppression refusée : des commandes, des paiements ou des accès ' +
        'bibliothèque s’appuient sur ce catalogue. Rien n’a été supprimé — ' +
        'un historique de vente ne s’efface pas par une commande de ' +
        'développement. Pour repartir de zéro en local : ' +
        '`pnpm exec prisma migrate reset`, puis `pnpm db:seed`.',
    );
    process.exitCode = 1;
    return;
  }

  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

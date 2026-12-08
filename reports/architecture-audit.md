# GeBook — Audit architectural, structurel et technique

- **Date** : audit du 2026-11-21 · corrections du 2026-11-23 au 2026-11-24 (§J)
- **Dépôt / branche** : `develop` @ `2d26ebe`
- **Nature** : audit **en lecture seule**. Aucun fichier applicatif n'a été modifié. Seul ce rapport a été créé.
- **Périmètre** : architecture, organisation des fichiers, séparation des responsabilités, conventions, lisibilité, documentation, reprise du projet, préparation au déploiement, fondations de test.
- **Hors périmètre** : la correction fonctionnelle des flux métier (paiements, commandes, commissions) a déjà été auditée le 2026-10-16 — voir [`software-engineering-audit.md`](software-engineering-audit.md), [`critical-flows-analysis.md`](critical-flows-analysis.md), [`remediation-roadmap.md`](remediation-roadmap.md). Ce rapport ne la refait pas et ne la contredit pas : il traite l'axe **structure**, l'autre traitait l'axe **exactitude**.

### Outils d'analyse réellement exécutés

| Outil | Commande | Résultat |
|---|---|---|
| TypeScript | `backend: tsc --noEmit` | **0 erreur** |
| TypeScript | `frontend: next typegen && tsc --noEmit` | **0 erreur** |
| ESLint | `backend: eslint "{src,test,prisma}/**/*.ts"` | **0 erreur, 0 avertissement** |
| ESLint | `frontend: eslint` | **0 erreur, 5 avertissements** |
| Détection de cycles | graphe d'imports maison (393 fichiers, 1 365 arêtes) | **0 dépendance circulaire** |
| `pnpm audit --prod` | backend + frontend | **1 + 4 critiques, 12 + 11 élevées** |
| Graphe de connaissance | `graphify query` (index du 25/08) | périmé, exploité seulement pour l'orientation |

Mesures : backend **27 063 LOC** / 229 fichiers TS · frontend **25 791 LOC** / 196 fichiers TS+TSX · schéma Prisma 1 349 lignes / 33 migrations.

---

## A. Résumé exécutif

GeBook est un projet **bien architecturé**, nettement au-dessus de la moyenne pour son stade. Le découpage backend est franc, les contrôleurs sont minces, les frontières techniques sont explicites, les commentaires expliquent les décisions plutôt que le code, et il n'y a **aucune dépendance circulaire** ni dans le backend ni dans le frontend. La validation d'environnement au démarrage, l'isolation multi-tenant par RLS PostgreSQL, le pattern pilote/registre pour les prestataires de paiement et les Dockerfiles multi-étapes sont du travail de niveau professionnel. Il n'y a **pas de restructuration majeure à faire**.

Les risques réels ne sont pas architecturaux, ils sont au niveau des **dépendances**, du **harnais de test** et de la **documentation de reprise** :

1. **Next.js 16.3.0 porte quatre avis critiques d'exécution de code à distance non authentifiée** (corrigés en 16.4.5+). C'est le risque le plus élevé du dépôt, et il se corrige par une montée de version.
2. **La suite e2e n'a aucune frontière d'environnement.** `test/jest-e2e.json` ne déclare ni `setupFiles` ni `globalSetup` : les tests lisent le `backend/.env` du développeur. Celui présent sur cette machine contient `STORAGE_DRIVER=r2` avec des identifiants réels. Un `pnpm test:e2e` écrit donc dans le bucket de production — ce n'est pas une hypothèse, c'est arrivé pendant l'audit du 16 octobre. Tant que ce n'est pas corrigé, aucun nouveau développeur ne peut lancer les tests sans risque.
3. **Le frontend n'a aucun test et aucun outil de test installé.** 25 791 lignes, dont les 10 137 du back-office, sans filet.
4. **Un repreneur ne peut pas démarrer seul.** Le README pointe vers un fichier inexistant, décrit une arborescence qui n'existe plus, et exige des versions de Node et PostgreSQL qui ne sont celles ni du Docker ni de la CI. À côté, `docs/` contient 366 Ko de cinq journaux de progression qui se recouvrent, dont quatre figés depuis septembre, sans index indiquant lequel fait foi.

Autrement dit : **les fondations techniques sont saines, c'est la couche d'accueil du projet qui ne l'est pas.** Un développeur expérimenté comprendra l'architecture en une demi-journée en lisant le code. Un développeur débutant se perdra, non pas dans le code, mais dans les documents.

---

## B. Architecture actuelle

### Arborescence réelle

```text
gebook/
├── backend/                       API NestJS 11 + Prisma 7 + PostgreSQL 17
│   ├── prisma/                    schema.prisma (1 349 L) · 33 migrations · seed.ts
│   └── src/
│       ├── main.ts                amorçage : helmet, CORS, ValidationPipe, filtre global
│       ├── app.module.ts          composition : 17 modules métier + Config + Throttler
│       ├── config/environment.ts  schéma d'environnement validé au démarrage (585 L)
│       ├── prisma/                PrismaService + contexte RLS
│       ├── common/                filtre d'exception, crypto, validation, rich-text
│       ├── generated/prisma/      client Prisma généré (hors versionnement)
│       └── modules/              19 modules métier
│           ├── payments/          8 175 LOC — pilotes, registres, webhooks, money, phone
│           ├── catalog/           4 007 LOC — public + sous-dossier admin/
│           ├── auth/              2 284 LOC — session, OTP, gardes, Turnstile, throttle
│           ├── tenants/           1 913 LOC — contexte tenant, équipe, réglages
│           ├── commissions/       1 951 LOC — gel des montants, revenus, statistiques
│           └── files/ orders/ preview/ payouts/ mail/ library/ settings/
│               setup/ contact/ activity-log/ system/ health/
├── frontend/                      Next.js 16.3 (App Router) + React 19 + Tailwind 4
│   ├── app/                       4 821 LOC — routes groupées (site)/(admin)/(auth)
│   │   └── api/*/[...path]/       relais BFF serveur-à-serveur vers l'API
│   ├── proxy.ts                   filtre de session (convention Next 16, ex-middleware)
│   └── src/
│       ├── components/            16 847 LOC — ui/ admin/ catalog/ layout/ auth/ ...
│       ├── hooks/                 29 LOC (un seul fichier)
│       └── lib/                   2 823 LOC — 38 fichiers plats
├── docker/                        Caddyfile · init du rôle applicatif PostgreSQL
├── docs/                          366 Ko · 8 documents
├── reports/                       audit du 2026-10-16 + ce rapport
├── graphify-out/                  5,7 Mo d'index de graphe versionné (périmé)
├── docker-compose.yml             347 L (prod) · .staging.yml 230 L · .local.yml 32 L
└── .gitlab-ci.yml                 lint + typecheck + tests, deux jobs indépendants
```

### Responsabilités en place

**Le flux de données est unidirectionnel et respecté sans exception** :

```text
PostgreSQL → Prisma → service NestJS → contrôleur → HTTP
          → relais Next.js (app/api/*) ou Server Component → écran
```

| Couche | Rôle observé | Verdict |
|---|---|---|
| `main.ts` | sécurité transverse, aucun métier | net |
| `app.module.ts` | composition uniquement | net |
| `config/` | contrat d'environnement, refus de démarrer si invalide | net |
| `prisma/` | unique point de connexion + propagation du contexte RLS | net |
| `common/` | utilitaires réellement transverses… **sauf un fichier** (D-05) | une exception |
| `modules/*/` contrôleurs | validation déclarative + délégation. 2 370 L pour 29 contrôleurs, soit **82 lignes de moyenne** | exemplaire |
| `modules/*/` services | logique métier. **Trois services concentrent trop** (D-06) | à améliorer |
| `modules/*/dto` | DTO d'entrée (class-validator) et types de réponse | net |
| `modules/payments/drivers/` | ports/adaptateurs par prestataire, substituables | exemplaire |
| `frontend/app/` | routage et composition de page | net |
| `frontend/app/api/*` | relais d'authentification, **zéro métier** (vérifié) | net |
| `frontend/src/lib/` | API, Server Actions, schémas partagés, utilitaires — **tout mélangé à plat** (D-07) | à améliorer |
| `frontend/src/components/admin/` | composants écran de 500 à 735 L mêlant 4 préoccupations (D-09) | à améliorer |

### Dépendances entre modules (hors tests)

`auth` est le socle : 44 fichiers importent `auth.types.ts`, 25 importent `auth.guard.ts`. `prisma.service.ts` a 37 entrants. C'est exactement la forme attendue — des feuilles très partagées, pas des cycles.

Aucun cycle n'existe. Le cas qui aurait pu en être un — `tenants` → `commissions` (4 imports) et `commissions` → `tenants` (2 imports) — n'en est pas un : `commissions` n'importe qu'un type et une constante depuis `tenant-context.ts`, un fichier feuille qui ne réimporte rien. La dépendance de module NestJS, elle, est bien à sens unique (`TenantsModule` importe `CommissionsModule`).

---

## C. Points conformes — à préserver tel quel

Ce sont des décisions à ne pas défaire pendant la phase de correction.

1. **Contrôleurs minces.** 82 lignes de moyenne, délégation systématique. Le piège « le contrôleur contient toute la logique » est évité partout. `tenant-settings.controller.ts` ou `catalog.controller.ts` sont des modèles.
2. **Validation d'environnement au démarrage** (`config/environment.ts`). Le processus refuse de démarrer si `APP_DEBUG` est actif en production, si un secret a gardé sa valeur de développement (webhook, setup, chiffrement, Turnstile), si `CREDENTIALS_ENCRYPTION_KEY` ne fait pas 32 octets, si `FEEXPAY_API_URL` n'est pas en HTTPS en production, ou si `STORAGE_DRIVER=r2` sans identifiants. C'est la meilleure défense possible contre une mauvaise configuration — et c'est rare de la voir aussi complète.
3. **Isolation multi-tenant par RLS PostgreSQL**, avec le contexte posé par transaction via `set_config(..., is_local => true)` et non par connexion. Le commentaire de `prisma.service.ts` explique précisément pourquoi (réutilisation des connexions du pool). Le rôle applicatif, créé par `docker/postgres/init/01-app-role.sh`, n'a ni `SUPERUSER` ni `BYPASSRLS`, et **le même script est rejoué en CI** plutôt que dupliqué en SQL.
4. **Pattern pilote + registre pour les paiements.** `payment-driver.ts`, `payout-driver.ts`, leurs registres, et cinq implémentations (FeexPay, OpenPay, CinetPay, PawaPay, Fake) avec chacune son `.spec.ts`. Le reste de l'application ne sait jamais quel prestataire est actif. Même principe appliqué au stockage (`local` / `r2`). C'est de l'architecture hexagonale appliquée **là où elle sert**, pas partout.
5. **Qualité des commentaires.** Ils expliquent le *pourquoi* et les conséquences d'un changement, jamais le *quoi*. Exemples : le `rawBody: true` de `main.ts` (sans lui aucune signature de webhook n'est recalculable), le `--chown=node:node` du Dockerfile frontend (sinon `EACCES` sur le cache ISR), le choix de `bookworm-slim` plutôt qu'Alpine (`argon2` est natif et musl n'a pas de binaire publié). C'est précisément la consigne de la mission, déjà appliquée.
6. **Aucune dépendance circulaire**, dans les deux applications.
7. **Fondation de test backend solide** : 32 fichiers `.spec.ts` unitaires + 18 suites e2e (8 920 LOC), dont `multi-tenant-rls.e2e-spec.ts` qui teste l'isolation elle-même. Les doublures sont propres et nommées (`test/support/fake-mail.ts`, `fake-virus-scanner.ts`).
8. **Dockerfiles de qualité production** : multi-étapes avec `prod-deps` élaguées, étape `migrator` séparée qui garde les dépendances de développement là où elles sont nécessaires, `USER node`, `HEALTHCHECK`, `enableShutdownHooks()` côté Nest, et chaque particularité justifiée en commentaire.
9. **Aucun secret versionné.** `git ls-files` ne remonte que des `.env*.example` et le `frontend/.env.development` non sensible. Les `.dockerignore` excluent `.env*`. Aucun artefact de build versionné (`dist/`, `.next/`, `generated/`).
10. **Code propre** : zéro `TODO`/`FIXME`/`HACK` réel dans tout le code applicatif, `tsc` et ESLint au vert, et un `tsconfig` backend strict (`noUnusedLocals`, `noUnusedParameters`, `noImplicitOverride`, `noFallthroughCasesInSwitch`).
11. **Conventions explicites et tenues** : anglais technique / français utilisateur, URL publiques en français et API en anglais, pas de couche `repositories/` au-dessus de Prisma, pas de module par table. Ces règles sont écrites dans le README et réellement respectées dans le code.
12. **Relais BFF sans logique.** `app/api/admin/[...path]/route.ts` ne fait que transporter la requête. La règle « validation, autorisation et écriture restent dans NestJS » est écrite en tête du fichier et respectée. C'est ce qui garantit qu'aucune règle métier ne fuit vers le frontend.

---

## D. Problèmes identifiés

### D-01 — Next.js 16.3.0 : quatre avis critiques d'exécution de code à distance

- **Fichier** : `frontend/package.json:27` — `"next": "16.3.0"`
- **Problème** : `pnpm audit --prod` remonte sur `next` 4 avis **CRITIQUES** (RCE non authentifiée sur serveur Windows, RCE dans l'API d'optimisation d'images ×2, RCE dans `use cache`) et 3 **ÉLEVÉS** (RCE `next/og`, SSRF dans l'optimisation d'images, DoS du routeur App via Server Actions). Toutes les versions `>=16.0.0 <=16.4.4` sont concernées ; le correctif est en **16.4.5**.
- **Pourquoi c'est un problème** : ce sont des exécutions de code à distance **non authentifiées**. Le frontend est la seule surface exposée publiquement derrière Traefik/Caddy ; il porte le cookie de session et relaie les appels vers l'API.
- **Conséquences** : compromission complète du conteneur frontend, donc du relais authentifié vers l'API, donc des sessions en transit.
- **Correction** : monter `next` et `eslint-config-next` en `16.4.5` au minimum, relancer `pnpm typecheck && pnpm lint && pnpm build`, puis vérifier le rendu des pages qui utilisent `next/image` et les Server Actions.

### D-02 — `proxy-addr` critique, aggravé par `trust proxy` et le throttle par IP

- **Fichiers** : `backend/src/main.ts:36` (`app.set('trust proxy', 1)`) · chaîne `@nestjs/platform-express > express > proxy-addr`
- **Problème** : avis **CRITIQUE** « usurpation d'IP via un sous-réseau de confiance IPv4-mapped IPv6 ».
- **Pourquoi c'est un problème** : le projet s'appuie explicitement sur `request.ip` pour deux mécanismes de sécurité — le `ThrottlerGuard` global (100 req/min par IP, `app.module.ts`), le throttle des extraits gratuits (`SampleThrottleService`) — et pour la journalisation d'IP des téléchargements. Le commentaire de `main.ts:28-35` documente d'ailleurs cette dépendance.
- **Conséquences** : un client peut forger l'IP vue par Express et contourner les limitations de débit ; les IP journalisées ne sont plus fiables comme preuve.
- **Correction** : mettre à jour `@nestjs/platform-express` (et donc Express) vers une version corrigée, puis confirmer en intégration que `request.ip` renvoie bien l'IP réelle du client derrière Traefik.

### D-03 — La suite e2e n'a aucune frontière d'environnement

- **Fichiers** : `backend/test/jest-e2e.json` (aucun `setupFiles`, `globalSetup` ni `setupFilesAfterEnv`) · `backend/.env:35` (`STORAGE_DRIVER=r2` + identifiants réels) · aucune occurrence de `STORAGE_DRIVER` dans tout `backend/test/`
- **Problème** : la configuration e2e n'impose aucune variable d'environnement. `AppModule` charge donc `.env.development` puis `.env`, c'est-à-dire la configuration personnelle du développeur, y compris le pilote de stockage et l'URL de base de données.
- **Pourquoi c'est un problème** : un harnais de test doit définir son propre environnement, pas hériter de celui de la machine. C'est une frontière architecturale manquante, pas un oubli de test.
- **Conséquences** : **déjà constatées** — l'audit du 16 octobre a écrit ~9 fichiers de test dans le bucket Cloudflare R2 réel (`software-engineering-audit.md` §0). Le même mécanisme peut viser la base de données de développement. Pour un nouveau développeur, `pnpm test:e2e` est une commande dangereuse, ce qu'aucune documentation ne signale.
- **Correction** : ajouter `"setupFiles": ["<rootDir>/support/test-env.ts"]` à `jest-e2e.json`, et dans ce fichier forcer `STORAGE_DRIVER=local`, `NODE_ENV=test`, une `DATABASE_URL` dédiée et un refus explicite de démarrer si l'URL pointe ailleurs qu'une base de test. Même traitement pour la configuration Jest unitaire de `backend/package.json`.

### D-04 — `multer` 2.2.0 : trois avis élevés de déni de service sur le chemin de téléversement

- **Fichier** : `backend/package.json:21` — `"multer": "^2.2.0"`
- **Problème** : trois avis **ÉLEVÉS** (nom de champ multipart forgé, fuite de descripteur de fichier à l'abandon, index de tableau surdimensionné).
- **Pourquoi c'est un problème** : `multer` est sur le chemin de tous les téléversements authentifiés — couvertures d'œuvres, photos d'auteur, logos et bannières de tenant, fichiers PDF des œuvres (`admin-works.service.ts:897` `uploadFormatFile`, `tenant-settings.controller.ts:78-105`).
- **Conséquences** : un membre d'équipe tenant authentifié peut saturer le processus de l'API.
- **Correction** : monter `multer` et `@types/multer` vers une version corrigée, puis relancer les suites e2e de téléversement (`admin-catalog`, `library`, `preview`) — **après** D-03, sinon elles réécriront dans R2.

### D-05 — Un service métier vit dans `common/`, et `common/` dépend de `modules/`

- **Fichier** : `backend/src/common/activity-log.service.ts:6-10`
- **Problème** : ce service importe `modules/auth/auth.types`, `modules/tenants/tenant-context` (constante `TENANT_MANAGEMENT_ROLES` incluse) et deux DTO depuis `modules/activity-log/dto/`. C'est le **seul** fichier de `common/` à dépendre de `modules/` (vérifié exhaustivement). En miroir, `modules/activity-log/activity-log.module.ts:2` va chercher son propre fournisseur dans `common/`.
- **Pourquoi c'est un problème** : `common/` doit être une feuille — du code dont tout le monde dépend et qui ne dépend de personne. Ici la dépendance est inversée, et un module métier complet est éparpillé sur deux emplacements. C'est exactement le mécanisme par lequel un dossier transverse se transforme en dépotoir de logique métier : le fichier a 23 entrants, donc chaque nouvelle règle d'autorisation qu'on y ajoute est importée partout.
- **Conséquences** : la frontière `common/` cesse d'être crédible, donc cesse d'être respectée ; le module `activity-log` n'est pas lisible d'un seul endroit ; impossible d'interdire mécaniquement `common/ → modules/` par une règle de lint tant que cette exception existe.
- **Correction** : déplacer `activity-log.service.ts` et `activity-log.service.spec.ts` vers `modules/activity-log/`, corriger les imports des 23 appelants (purement mécanique : `common/activity-log.service` → `modules/activity-log/activity-log.service`), puis poser la règle de dépendance interdisant `common/ → modules/`.

### D-06 — Trois services concentrent trop de responsabilités

- **Fichiers** :
  - `backend/src/modules/catalog/admin/admin-works.service.ts` — **1 127 L**, 18 méthodes
  - `backend/src/modules/payments/payments.service.ts` — **1 122 L**, 20 méthodes
  - `backend/src/modules/commissions/commissions.service.ts` — **677 L**, 9 méthodes
- **Problème** : chacun couvre plusieurs responsabilités distinctes.
  - `admin-works` gère **trois agrégats différents** : les œuvres (`create`/`update`/`remove`/`list`/`findOne`/`stats`, l. 273-633), la mise en avant (`listFeaturable`/`setFeatured`, l. 634-757), et les formats avec leurs fichiers (`createFormat` → `previewFile` → `readAndVerifyPrivateFile`, l. 811-1047).
  - `payments` enchaîne l'initiation (`initialize`, l. 139), la synchronisation de statut (`syncStatus`, l. 361), la réception de webhook (`handleWebhook` → `processAccepted` → `applyOutcome` → `recordEvent`/`closeEvent`, l. 493-1077), le remboursement (`refund`, l. 697), la simulation (`simulate`, l. 852), la notification (`notifyPaymentOutcome`, l. 624) et la résolution de prestataire (`resolveProvider`, l. 1078).
  - `commissions` mélange le gel des montants à la commande (`freezeForOrder`, l. 85) et six méthodes de statistiques et séries temporelles (l. 168-580).
- **Pourquoi c'est un problème** : ces fichiers sont déjà les points de contention du dépôt. Toute évolution du catalogue, du paiement ou des revenus passe par eux, donc tout conflit de fusion aussi. Et surtout : ils sont la raison pour laquelle un nouveau développeur ne peut pas intervenir sans tout lire.
- **Conséquences** : coût de compréhension élevé, régressions par effet de bord, conflits de fusion dès que deux personnes travaillent sur le même domaine, et une couverture de test qui ne peut viser une responsabilité sans instancier les autres.
- **Correction** : découper **par responsabilité déjà visible**, sans inventer de couche.
  - `admin-works.service.ts` → `admin-works.service.ts` (CRUD) + `admin-featured-works.service.ts` + `admin-work-formats.service.ts`. Les trois contrôleurs existants ne bougent pas ; seuls les fournisseurs injectés changent.
  - `payments.service.ts` → `payment-initiation.service.ts` + `payment-webhook.service.ts` (webhook, `applyOutcome`, journal d'événements) + `payment-refund.service.ts` + `payment-notifier.service.ts`. `resolveProvider`/`defaultProviderCode` rejoignent `provider-config.service.ts`, qui existe déjà.
  - `commissions.service.ts` → `commissions.service.ts` (gel des montants) + `revenue-statistics.service.ts` (statistiques et séries).
  - **Impératif** : refactorisation à comportement constant, validée par les suites e2e `payments`, `commissions` et `admin-catalog` existantes — et **après D-03**, pour que ces suites soient sûres à exécuter.

### D-07 — `frontend/src/lib/` : 38 fichiers plats, cinq catégories implicites, zéro documentation

- **Dossier** : `frontend/src/lib/` (2 823 LOC)
- **Problème** : il existe une convention réelle et cohérente, mais elle n'est portée que par les suffixes de noms de fichiers, et n'est écrite nulle part :

  | Catégorie | Marqueur | Exemples | Nombre |
  |---|---|---|---|
  | Client HTTP navigateur | `"use client"` + suffixe `-api` | `admin-api.ts`, `account-api.ts`, `author-api.ts`, `admin-upload.ts` | 4 |
  | Server Actions | `"use server"` + suffixe `-actions` | `auth-actions.ts`, `order-actions.ts`, `tenant-actions.ts`, `payment-actions.ts`, `contact-actions.ts`, `setup-actions.ts` | 6 |
  | Lecture serveur | `import { cookies } from "next/headers"`, **sans suffixe** | `auth.ts`, `orders.ts`, `library.ts`, `tenant.ts`, `commissions.ts`, `payments.ts`, `distribution-terms.ts` | 7 |
  | Isomorphe | suffixe `-shared` | `auth-shared.ts`, `cart-shared.ts`, `tenant-shared.ts`, `payment-shared.ts` | 4 |
  | Utilitaires purs | aucun marqueur | `format.ts`, `slugify.ts`, `utils.ts`, `assets.ts`, `rich-text.ts`, … | 17 |

- **Pourquoi c'est un problème** : la catégorie la plus dangereuse — le code serveur uniquement — est la seule qui n'a **aucun marqueur dans son nom**. Le voisinage `auth.ts` / `auth-actions.ts` / `auth-shared.ts` est indéchiffrable pour qui arrive : rien n'indique que le premier casse le build s'il est importé depuis un composant client. C'est le piège « le dossier `utils` finit par contenir toute la logique » cité dans la mission, à mi-chemin : la logique métier n'y est pas encore, mais la frontière serveur/client y est déjà invisible.
- **Conséquences** : erreurs de build obscures pour un nouveau développeur, risque d'importer du code serveur dans un bundle client, et une tentation croissante de déposer de la logique métier dans un dossier sans règle.
- **Correction** : regrouper par rôle, le nom du dossier portant la contrainte.
  ```text
  src/lib/
  ├── api/        clients HTTP navigateur ("use client")
  ├── actions/    Server Actions ("use server")
  ├── server/     lecture serveur uniquement (cookies/headers) — jamais importé côté client
  ├── shared/     schémas et constantes isomorphes
  └── utils/      utilitaires purs, sans I/O
  ```
  Déplacements purs, sans réécriture : `tsc` et `next build` valident l'opération. Un `README.md` de cinq lignes dans `src/lib/` fixe la règle.

### D-08 — Les types de réponse de l'API sont recopiés à la main dans les composants

- **Fichiers** : `frontend/src/components/admin/*.tsx` (33 fichiers), par ex. `work-editor.tsx:41-77` (`WorkTranslation`, `Work`, `Option`, `Paginated`)
- **Problème** : chaque composant redéclare localement la forme des réponses de l'API. Mesuré sur tout le frontend : **`Paginated` est déclaré 10 fois**, et `Author`, `Category`, `AdminOrder`, `TenantProfile`, `AuthorTranslation`, `CategoryTranslation`, `AuthorOption` chacun 2 fois. Côté backend ces formes existent déjà (`catalog/dto/catalog.response.ts`, `tenants/dto/tenant-profile.response.ts`, …) mais ne sont partagées d'aucune façon.
- **Pourquoi c'est un problème** : il n'existe aucun contrat vérifié entre les deux applications. Renommer un champ dans un DTO backend compile sans erreur côté frontend et casse à l'exécution. Le README annonce qu'un `packages/shared` « sera introduit le jour où du code sera réellement partagé » — ce jour est arrivé, et la duplication s'est installée à la place.
- **Conséquences** : dérive silencieuse entre API et UI, 10 définitions de pagination à maintenir, et une modification de schéma qui ne se détecte qu'en cliquant dans l'interface.
- **Correction** — par ordre de coût croissant, le premier niveau suffit pour l'instant :
  1. Centraliser dans `frontend/src/lib/shared/api-types.ts` les formes réellement partagées (`Paginated<T>` d'abord, puis les entités dupliquées), et faire importer les composants depuis là. Coût faible, gain immédiat.
  2. Plus tard seulement, si la duplication réapparaît : générer un contrat depuis le backend (`@nestjs/swagger` + génération de types) ou introduire le `packages/shared` annoncé. **Ne pas faire ce second niveau maintenant** : il impose un workspace pnpm unifié, contre la décision documentée de garder les deux applications indépendantes.

### D-09 — Composants d'administration : dossier plat et quatre préoccupations par fichier

- **Dossier** : `frontend/src/components/admin/` — **33 fichiers plats, 10 137 LOC** (39 % du frontend)
- **Problème** : onze fichiers dépassent 300 lignes (`work-editor.tsx` 735, `commission-rule-manager.tsx` 686, `payment-providers-manager.tsx` 655, `category-manager.tsx` 574, `author-manager.tsx` 566, `tenant-settings-manager.tsx` 554, …). Chacun mélange quatre choses : les types de l'API, le schéma de validation `zod`, les `useQuery`/`useMutation` React Query, et le rendu. En regard, `src/hooks/` ne contient **qu'un seul fichier de 29 lignes** : aucune logique d'état n'est extraite. Et le dossier est plat, alors que les fichiers se regroupent nettement par domaine (œuvres, auteurs, catégories, commandes, paiements, reversements, équipe, réglages).
- **Pourquoi c'est un problème** : ce sont les écrans les plus modifiés du projet, et aussi les moins testables — on ne peut pas tester la logique d'un formulaire sans monter tout l'écran. Le dossier plat oblige à lire 33 noms pour trouver le bon.
- **Conséquences** : coût de modification élevé sur la partie la plus active, impossibilité pratique de tester, duplication des schémas `zod` et des types (cf. D-08).
- **Correction** — progressive, sans big bang :
  1. Regrouper par domaine : `admin/works/`, `admin/authors/`, `admin/categories/`, `admin/orders/`, `admin/payments/`, `admin/payouts/`, `admin/team/`, `admin/settings/`, et `admin/shell/` pour le châssis commun (`admin-page.tsx`, `admin-shell.tsx`, `admin-topbar.tsx`, `admin-pagination.tsx`, `admin-nav.ts`, `id-cell.tsx`, `data-table-action-menu.tsx`). Déplacements purs.
  2. Pour les trois plus gros seulement, extraire les requêtes et mutations dans un hook `use-*.ts` à côté du composant, et le schéma `zod` dans un `*.schema.ts`. Le composant garde le rendu.
  3. **Ne pas** généraliser à les 33 fichiers : ceux de moins de 200 lignes sont lisibles tels quels.

### D-10 — Aucun test et aucun outil de test côté frontend

- **Fichier** : `frontend/package.json` — **zéro** occurrence de `jest`, `vitest`, `playwright`, `@testing-library` ou `cypress`, et aucun script `test`
- **Problème** : 25 791 lignes sans aucun filet, dont les 10 137 du back-office. Le backend, lui, a 32 specs unitaires et 18 suites e2e.
- **Pourquoi c'est un problème** : ce n'est pas un reproche de couverture sur des fonctionnalités inachevées — c'est l'**absence de la fondation elle-même**. Tant qu'aucun lanceur n'est installé, personne ne peut écrire le premier test, et la CI ne pourra jamais en exécuter.
- **Conséquences** : les refactorisations D-07 et D-09 ne peuvent être validées que par `tsc` et un clic manuel ; aucune régression d'interface n'est détectable automatiquement.
- **Correction** : installer **Vitest + Testing Library** (cohérent avec Next 16 et React 19), ajouter le script `test`, et écrire les quelques tests qui paient tout de suite — ceux qui couvrent le code sans dépendance réseau : `src/lib/format.ts`, `slugify.ts`, `work-status.ts`, `translation-form.ts`, `cart-shared.ts`, et les schémas `zod` partagés. Ne pas viser une couverture de composants maintenant.

### D-11 — Le README empêche un démarrage autonome

- **Fichier** : `README.md`
- **Problèmes, ligne par ligne** :
  - **l. 4** : lien vers `../AUDIT.md`, présenté comme « la référence pour le *pourquoi* de chaque décision d'architecture ». Ce fichier **n'existe ni à la racine du dépôt ni au niveau parent** (vérifié). Le document censé porter toutes les décisions d'architecture est introuvable.
  - **l. 11** : l'arborescence est donnée sous `new_stack/`, nom qui n'existe plus — la racine est `gebook/`.
  - **l. 31-33** : prérequis « Node.js 24 ou supérieur » et « PostgreSQL 16 ou supérieur », alors que **les deux Dockerfiles et la CI utilisent `node:22`** et que `docker-compose.yml` utilise `postgres:17-bookworm`.
  - Aucun `.nvmrc`, aucun champ `engines` dans les trois `package.json`.
- **Pourquoi c'est un problème** : ce sont les trois premières informations qu'un repreneur lit, et toutes les trois sont fausses. Sans pin de version, chacun travaille sur un Node différent de celui qui construit l'image.
- **Conséquences** : un développeur sur Node 24 peut voir passer en local ce qui échoue en CI sur Node 22 (et inversement) ; la dérive de version native est le pire mode de panne de `argon2`, module compilé.
- **Correction** : corriger les trois points, aligner sur Node 22 / PostgreSQL 17, ajouter un `.nvmrc` à la racine (`22`) et `"engines": { "node": ">=22 <23", "pnpm": ">=10" }` dans les `package.json`. Et soit retrouver `AUDIT.md` et le versionner dans `docs/`, soit remplacer le lien par le `docs/ARCHITECTURE.md` du point D-12.

### D-12 — Aucune documentation d'architecture, de contribution ni d'API

- **Absents** : `docs/ARCHITECTURE.md`, `CONTRIBUTING.md`, `docs/adr/`, `docs/README.md` (index), et toute documentation d'API — **`@nestjs/swagger` n'est pas installé** (0 occurrence dans `backend/package.json`)
- **Problème** : 29 contrôleurs exposent leurs routes sans aucune description consultable. Il n'y a aucun document qui explique les frontières de modules, le rôle des relais `app/api/*`, le fonctionnement du contexte RLS ou la place d'une nouvelle fonctionnalité. Les conventions existent, mais noyées dans le README entre une procédure de seed et la formule des commissions.
- **Pourquoi c'est un problème** : la mission demande qu'un développeur sache **où ajouter** et **où modifier** une fonctionnalité. Aujourd'hui cette information n'existe que dans le code et dans la tête de ses auteurs.
- **Conséquences** : chaque reprise coûte une rétro-ingénierie ; les décisions d'architecture (pas de `repositories/`, pas de module par table, RLS plutôt que filtrage applicatif, pilotes plutôt que `if` par prestataire) ne sont ni tracées ni justifiées, donc seront défaites par le premier arrivant.
- **Correction** :
  1. `docs/ARCHITECTURE.md` — le flux de données, le tableau des modules avec leurs responsabilités et leurs dépendances autorisées, le rôle de `app/api/*`, le fonctionnement du contexte RLS, et **« où ajouter une fonctionnalité »** en une recette numérotée. Viser 3 à 4 pages, pas plus.
  2. `CONTRIBUTING.md` — conventions de nommage, de commit, de branche, hooks de pré-commit, commandes de vérification avant poussée.
  3. `docs/adr/` — une décision par fichier court, pour les cinq choix structurants déjà pris.
  4. Documentation d'API : ajouter `@nestjs/swagger`, exposer `/docs` **hors production**. Les DTO existants portent déjà les décorateurs `class-validator`, donc la description est en grande partie déductible pour un coût faible.

### D-13 — `docs/` : 366 Ko de journaux redondants, sans index ni date de validité

- **Dossier** : `docs/` (8 fichiers)

  | Fichier | Taille | Dernier commit |
  |---|---|---|
  | `GEBOOK_PROGRESS.md` | 181 Ko | 2026-09-03 |
  | `PAYMENT_PLATFORM_PROGRESS.md` | 54 Ko | 2026-09-01 |
  | `GEBOOK_CURRENT_STATE.md` | 48 Ko | 2026-09-03 |
  | `GEBOOK_PROJECT_STATUS.md` | 43 Ko | 2026-10-14 |
  | `AUDIT_V2_MULTI_TENANT.md` | 25 Ko | 2026-08-25 |
  | `FEEXPAY.md` · `STORAGE_R2_SETUP.md` · `DEPLOYMENT.md` | 16 Ko | sept. 2026 |

- **Problème** : quatre documents de 48 à 181 Ko décrivent « l'état » ou « la progression » du projet, se recouvrent largement, et sont figés depuis août-septembre, tandis qu'un cinquième (`GEBOOK_PROJECT_STATUS.md`) a été mis à jour en octobre. Rien n'indique lequel fait foi. Les trois documents réellement utiles et à jour (`DEPLOYMENT.md`, `FEEXPAY.md`, `STORAGE_R2_SETUP.md`) pèsent 16 Ko sur 366 et sont noyés.
- **Pourquoi c'est un problème** : de la documentation périmée est plus nuisible qu'absente — elle est lue, crue, et fait prendre de mauvaises décisions. C'est aussi ce qui fait qu'un repreneur abandonne : 366 Ko à trier avant d'écrire une ligne.
- **Conséquences** : perte de temps à la reprise, décisions fondées sur un état dépassé, et un `docs/` que personne ne maintient parce que personne ne sait quoi y maintenir.
- **Correction** : créer `docs/README.md` comme index d'une page indiquant pour chaque document son rôle et sa validité ; déplacer les quatre journaux historiques dans `docs/history/` avec un en-tête « instantané au AAAA-MM-JJ, non maintenu » ; garder à la racine de `docs/` uniquement ce qui est vivant (`ARCHITECTURE.md`, `DEPLOYMENT.md`, `FEEXPAY.md`, `STORAGE_R2_SETUP.md`). Ne rien supprimer.

### D-14 — Le backend n'a pas d'alias de chemins : imports relatifs profonds vers le client généré

- **Fichier** : `backend/tsconfig.json` — `baseUrl: "./"` mais **aucun `paths`**
- **Problème** : les modules atteignent le client Prisma généré par des chemins relatifs profonds, par exemple `from '../../generated/prisma/client'`. Mesuré : **25 imports `catalog → generated`**, 19 pour `tenants`, 12 pour `payments`.
- **Pourquoi c'est un problème** : la mission cite explicitement « les imports utilisent des chemins incohérents ». Ici ils sont cohérents mais fragiles : tout déplacement de fichier casse une ligne de profondeur `../../`, et la dépendance au code généré est dispersée au lieu d'être nommée. Le frontend, lui, a bien son alias `@/*`.
- **Conséquences** : frein aux réorganisations (dont D-05 et D-06), bruit de revue, et aucun point unique pour changer l'emplacement du client généré.
- **Correction** : ajouter dans `tsconfig.json` les alias `@/*: ["src/*"]`, `@prisma-client: ["src/generated/prisma/client"]`, `@common/*`, `@modules/*`. Nest compile via `tsc` donc rien d'autre à configurer pour le build ; vérifier que `test/jest-e2e.json` et la configuration Jest de `package.json` déclarent le `moduleNameMapper` correspondant. À faire **avant** D-05 et D-06, pour que ces déplacements n'aient pas à réécrire des chemins relatifs.

### D-15 — Image frontend non optimisée pour la production

- **Fichier** : `frontend/Dockerfile` (étape `runtime`) · `frontend/next.config.ts`
- **Problème** : `next.config.ts` ne déclare pas `output: "standalone"`. L'image d'exécution copie donc l'intégralité de `node_modules` (élagué, mais complet) et démarre via `node_modules/.bin/next start` au lieu du serveur autonome généré.
- **Pourquoi c'est un problème** : le mode `standalone` existe précisément pour cet usage — il n'embarque que les dépendances réellement atteintes par le graphe de modules.
- **Conséquences** : image sensiblement plus lourde, donc poussées et déploiements plus lents, et une surface de dépendances plus large que nécessaire dans l'image en production.
- **Correction** : ajouter `output: "standalone"` à `next.config.ts`, puis dans le Dockerfile copier `.next/standalone`, `.next/static` et `public`, et démarrer par `CMD ["node", "server.js"]`. Vérifier que le relais `app/api/media/[...path]` et le cache ISR fonctionnent toujours (c'est le point sur lequel le commentaire `--chown=node:node` existant met en garde).

### D-16 — La CI ne fait aucune analyse de sécurité, ne construit aucune image, et n'exécute aucun test frontend

- **Fichier** : `.gitlab-ci.yml`
- **Problème** : le pipeline est bon sur ce qu'il couvre — `pnpm lint`, `tsc --noEmit`, `pnpm test`, `db:deploy`, `pnpm test:e2e` côté backend ; `lint`, `tsc`, `build` côté frontend, avec un service PostgreSQL et le vrai script de rôle applicatif. Mais il manque : aucune analyse de vulnérabilité de dépendances (`pnpm audit`), aucune analyse d'image (Trivy), aucun `docker build` (donc une régression de Dockerfile ne se découvre qu'au déploiement), aucun test frontend (il n'en existe pas — cf. D-10), aucun seuil de couverture.
- **Pourquoi c'est un problème** : D-01, D-02 et D-04 sont tous les trois des avis publics que `pnpm audit` remonte en quelques secondes. Ils sont passés inaperçus faute d'un job de quinze lignes.
- **Conséquences** : les vulnérabilités de dépendances s'accumulent sans signal ; une erreur de Dockerfile n'est détectée qu'en production.
- **Correction** : ajouter un job `security` (`pnpm audit --prod --audit-level high` sur les deux applications, d'abord en `allow_failure: true` le temps de résorber la dette, puis bloquant), un job `build:images` (`docker build` des deux Dockerfiles, sans publication), et Trivy sur les images construites. Quand D-10 sera fait, ajouter `pnpm test` au job frontend.

### D-17 — `graphify-out/` : 5,7 Mo d'index versionné et périmé

- **Fichiers** : `graphify-out/graph.json` (3,2 Mo), `graph.html` (2,5 Mo), `manifest.json`, `GRAPH_REPORT.md` — **tous versionnés** (`.gitignore` n'exclut que `.graphify_python`, `.graphify_root` et `cache/`)
- **Problème** : artefact généré, lourd, binaire en pratique, et **daté du 25 août** — soit avant les modules `payouts`, `openpay`, et les 12 migrations les plus récentes. Vérifié pendant cet audit : une requête sur l'architecture ne remonte aujourd'hui que des nœuds de fichiers de configuration.
- **Pourquoi c'est un problème** : c'est un artefact régénérable dans l'historique Git (il grossit chaque dépôt cloné), et il est trompeur — son `GRAPH_REPORT.md` décrit un projet qui n'existe plus.
- **Conséquences** : poids de clone inutile, bruit de diff, et un outil d'orientation qui désorienterait un nouveau développeur.
- **Correction** : ajouter `graphify-out/` au `.gitignore` et retirer les fichiers du suivi (`git rm --cached`), ou bien le régénérer et documenter la commande de rafraîchissement. Le `.gitignore` racine commente déjà l'intention de ne versionner que le régénérable utile : il suffit de l'étendre.

### D-18 — Cinq avertissements ESLint React Compiler

- **Fichiers** : `frontend/src/components/admin/economic-settings-manager.tsx:238`, `frontend/src/components/admin/work-list.tsx:176` (+ 3 autres)
- **Problème** : `react-hooks/incompatible-library` — la fonction `watch()` de React Hook Form ne peut pas être mémoïsée sûrement, donc le React Compiler **abandonne la compilation de ces composants**.
- **Pourquoi c'est un problème** : ce sont les seuls avertissements de tout le dépôt, et le message est explicite : les composants concernés perdent la mémoïsation automatique, et une valeur issue de `watch()` passée à un composant mémoïsé peut produire une UI périmée.
- **Conséquences** : perte de performance ciblée, et risque d'affichage incohérent dans `work-list` (où `watch("title")` alimente un `useEffect` qui écrit le slug) et dans `economic-settings-manager` (où la valeur est passée à `<PriceSimulator>`).
- **Correction** : remplacer `watch("champ")` par `useWatch({ control, name: "champ" })`. `work-editor.tsx` importe déjà `useWatch` — la bonne pratique existe dans le dépôt, il suffit de l'appliquer aux deux fichiers restants. Correction de quelques lignes qui ramène le dépôt à zéro avertissement.

### D-19 — Avis élevés sur `nodemailer` et `zod`

- **Fichiers** : `backend/package.json:22` (`nodemailer ^10.0.0`) · `frontend/package.json:50` (`zod ^4.4.3`)
- **Problème** : deux avis **ÉLEVÉS** de ReDoS sur l'`addressparser` de `nodemailer` (rétro-exploration quadratique, O(n²) sur adresses jointes par commentaires), un avis **ÉLEVÉ** d'épuisement mémoire sur `zod` lors de la validation de collections surdimensionnées. S'y ajoutent `source-map-js` (DoS, via `sanitize-html` et `next`) et `fast-uri` (4 avis, via `ajv`).
- **Pourquoi c'est un problème** : moins grave que D-01/D-02/D-04 parce que les entrées concernées ne sont pas directement contrôlées par un visiteur anonyme — les adresses passées à `nodemailer` viennent de comptes vérifiés, et les schémas `zod` valident des formulaires bornés. Mais `zod` valide bien des données d'origine utilisateur.
- **Conséquences** : déni de service sur l'envoi d'e-mails ou le rendu d'un formulaire, par un utilisateur authentifié.
- **Correction** : monter `nodemailer`, `zod` et `sanitize-html` vers les versions corrigées, dans le même lot que D-01/D-04, et valider par les suites e2e `auth` et `contact` qui couvrent déjà l'envoi d'e-mails.

### D-20 — `TenantStatisticsResponse` exporté depuis un fichier de service

- **Fichiers** : `backend/src/modules/tenants/tenant-settings.controller.ts:18-20` · `backend/src/modules/commissions/commissions.service.ts`
- **Problème** : un contrôleur du module `tenants` injecte `CommissionsService` et importe son type de réponse `TenantStatisticsResponse` **depuis le fichier de service**, alors que tous les autres types de réponse du projet vivent dans un `dto/*.response.ts`.
- **Pourquoi c'est un problème** : c'est le seul endroit du backend qui dévie de la convention « un type de réponse vit dans `dto/` ». Le contrat public d'un module devient dépendant de la structure interne d'un autre : déplacer une méthode dans `commissions.service.ts` casse un import du module `tenants`.
- **Conséquences** : couplage inutile entre deux modules, et une convention qui s'effrite — c'est le genre d'exception qu'un nouveau développeur imite.
- **Correction** : déplacer `TenantStatisticsResponse` (et les types de retour des séries temporelles) dans `modules/commissions/dto/statistics.response.ts`. L'injection du service entre modules reste légitime : les statistiques d'un espace *sont* une donnée de commissions, et `TenantsModule` importe déjà `CommissionsModule`. À traiter avec D-06, dont le découpage de `commissions.service.ts` touche les mêmes lignes.

---

## E. Architecture cible

L'architecture actuelle est **la bonne** : modulaire côté backend, par fonctionnalité côté frontend. Il n'y a ni Clean Architecture ni hexagonal à introduire globalement — ce serait ajouter des couches pour rien sur 53 000 lignes, contre l'esprit de la mission. L'approche hexagonale est déjà appliquée là où elle paie vraiment : les pilotes de paiement et de stockage.

La cible ci-dessous est donc l'arborescence actuelle **avec les corrections de la section D**, et rien de plus. Les éléments modifiés sont marqués `←`.

### Backend

```text
backend/src/
├── main.ts                    Amorçage et sécurité transverse (helmet, CORS, pipes, filtres).
│                              À y mettre : ce qui vaut pour toute requête, sans exception.
│                              À ne pas y mettre : toute règle propre à un domaine.
├── app.module.ts              Composition uniquement : imports de modules, gardes globales.
│                              À ne pas y mettre : aucun fournisseur métier.
├── config/                    ← Contrat d'environnement, découpé
│   ├── environment.ts             le schéma et `validateEnvironment` (D-03 de la §H)
│   └── validators/                un validateur par prestataire (feexpay, r2, …)
│                              À y mettre : tout ce qui est lu depuis l'environnement.
│                              À ne pas y mettre : des valeurs métier en dur.
├── prisma/                    Accès base : PrismaService, contexte RLS. Un seul point de connexion.
│                              À ne pas y mettre : des requêtes métier — elles vivent dans les services.
├── common/                    ← Transverse pur, **feuille** : ne dépend d'aucun module
│   ├── filters/ validation/ crypto/ rich-text.ts
│                              Règle à faire respecter : aucun import depuis `modules/`.
│                              (D-05 : `activity-log.service.ts` en sort)
├── generated/prisma/          Client généré. Jamais édité, jamais versionné.
│                              Atteint par l'alias `@prisma-client` (D-14), pas par `../../`.
└── modules/<domaine>/         Un dossier = un domaine métier, lisible seul
    ├── <domaine>.module.ts        déclare les dépendances autorisées du domaine
    ├── <domaine>.controller.ts    HTTP uniquement : validation déclarative + délégation
    ├── <domaine>.service.ts       règles métier. **Une responsabilité par service** (D-06)
    ├── dto/                       entrées (class-validator) et types de réponse
    │                              Règle : un type de réponse ne sort jamais d'un `.service.ts` (D-20)
    ├── guards/ decorators/        autorisation propre au domaine
    ├── drivers/                   (paiements, stockage) ports + adaptateurs substituables
    └── *.spec.ts                  tests unitaires à côté du code testé

    Modules découpés (D-06) :
      payments/   initiation · webhook · remboursement · notification · config prestataire
      catalog/admin/  œuvres · mise en avant · formats et fichiers
      commissions/    gel des montants · statistiques et séries
```

**Dépendances autorisées**, à figer par une règle de lint :

```text
main → app.module → modules/*
modules/* → common, config, prisma, generated     (toujours permis)
modules/* → modules/<autre>                        (permis, déclaré dans le .module.ts)
common, config, prisma → rien de modules/          (interdit — c'est D-05)
```

### Frontend

```text
frontend/
├── app/                       Routage et composition de page uniquement
│   ├── (site)/ (admin)/ (auth)/   groupes de routes, URL en français
│   └── api/*/[...path]/            relais d'authentification vers l'API
│                              À ne pas y mettre : aucune règle métier (règle actuelle, à garder)
├── proxy.ts                   Filtre de session (convention Next 16)
└── src/
    ├── components/
    │   ├── ui/                    briques génériques, sans connaissance du métier
    │   ├── admin/                 ← regroupé par domaine (D-09)
    │   │   ├── shell/                 châssis : page, topbar, nav, pagination, cellules
    │   │   └── works/ authors/ categories/ orders/ payments/ payouts/ team/ settings/
    │   │                              un dossier = un écran : composant, use-*.ts, *.schema.ts
    │   ├── catalog/ auth/ account/ layout/ preview/ payment/ providers/ motion/
    ├── hooks/                 ← hooks réellement réutilisés entre domaines
    │                              Un hook propre à un écran reste à côté de cet écran.
    └── lib/                   ← regroupé par rôle, le dossier porte la contrainte (D-07)
        ├── api/                   clients HTTP navigateur ("use client")
        ├── actions/               Server Actions ("use server")
        ├── server/                lecture serveur uniquement — jamais importé côté client
        ├── shared/                schémas et constantes isomorphes + `api-types.ts` (D-08)
        └── utils/                 utilitaires purs, sans I/O ni accès réseau
```

### Documentation cible

```text
README.md                  point d'entrée : ce qu'est GeBook, prérequis exacts, démarrage, tests
CONTRIBUTING.md            ← conventions, commits, branches, vérifications avant poussée
docs/
├── README.md              ← index : rôle et validité de chaque document
├── ARCHITECTURE.md        ← flux de données, modules et dépendances, où ajouter/modifier
├── DEPLOYMENT.md          existant, à jour
├── FEEXPAY.md             existant, à jour
├── STORAGE_R2_SETUP.md    existant, à jour
├── adr/                   ← une décision structurante par fichier court
└── history/               ← les quatre journaux figés, marqués non maintenus
```

---

## F. Analyse de la maintenabilité

### Pour un développeur expérimenté : **bonne**

Le code se lit tout seul. Les contrôleurs annoncent les routes, les services portent le métier, les commentaires expliquent les décisions non évidentes. En ouvrant `main.ts`, `app.module.ts` et un module, on a compris le projet. L'absence de cycles et la propreté de `tsc`/ESLint signifient qu'on peut refactoriser avec confiance.

Deux frictions réelles : les trois services-dieu (D-06) demandent une lecture complète avant toute modification, et l'absence de `docs/ARCHITECTURE.md` (D-12) oblige à déduire les frontières au lieu de les lire. Estimation de mise en route : **une demi-journée à une journée**.

### Pour un développeur débutant ayant des bases : **à améliorer**

Le code n'est pas le problème — l'accueil l'est. Dans l'ordre où il bloque :

1. Il suit le README, installe Node 24 et PostgreSQL 16, et travaille sur une pile différente de la CI et du Docker (D-11).
2. Il cherche `AUDIT.md`, présenté comme la référence d'architecture. Il ne le trouve pas (D-11).
3. Il ouvre `docs/` et trouve 366 Ko de cinq documents qui se contredisent partiellement, sans savoir lequel fait foi (D-13).
4. Il veut lancer les tests. `pnpm test:e2e` écrit dans le bucket de production, et rien ne l'en avertit (D-03).
5. Il importe `src/lib/auth.ts` depuis un composant client et reçoit une erreur de build incompréhensible (D-07).
6. Il veut ajouter un écran d'administration et doit choisir parmi 33 fichiers plats, puis copier un composant de 600 lignes qui mélange types, schéma, requêtes et rendu — en recopiant une dixième fois `Paginated` (D-08, D-09).
7. Il ne trouve aucune liste des routes de l'API (D-12).

**Rien là-dedans n'est de l'architecture.** Les sept points se corrigent par de la documentation, deux fichiers de configuration et des déplacements de fichiers — soit l'essentiel du plan P1 de la section H. C'est le meilleur rapport effort/résultat du projet.

### Indicateurs

| Indicateur | Mesure | Verdict |
|---|---|---|
| Dépendances circulaires | 0 / 393 fichiers | excellent |
| Taille moyenne de contrôleur | 82 lignes | excellent |
| Fichiers > 500 lignes | 4 backend / 11 frontend | à surveiller |
| `TODO`/`FIXME` réels | 0 | excellent |
| Erreurs `tsc` | 0 / 0 | excellent |
| Erreurs ESLint | 0 / 0 (5 avertissements) | excellent |
| Tests backend | 32 unitaires + 18 suites e2e (8 920 LOC) | bon |
| Tests frontend | 0, aucun outil installé | non conforme |
| Documentation d'architecture | absente | non conforme |
| Documentation d'API | absente | non conforme |

---

## G. Analyse de la Deployment Readiness

### Ce qui est prêt

- **Configuration** : séparation `development`/`staging`/`production` par fichiers `.env.*` et trois `docker-compose`. Validation au démarrage avec refus explicite sur secret de développement, `APP_DEBUG` en production, clé de chiffrement invalide, `FEEXPAY_API_URL` non HTTPS, `STORAGE_DRIVER=r2` sans identifiants. Aucun secret en dur, aucun secret versionné, aucune dépendance à un chemin local.
- **Conteneurisation** : multi-étapes, `prod-deps` élaguées, `USER node`, `HEALTHCHECK` sur les deux images, `enableShutdownHooks()` côté Nest, volumes nommés (`database-data`, `backend-storage`, `clamav-data`), réseaux séparés (`internal` / `dokploy-network`), `restart: unless-stopped`. Les `.dockerignore` excluent les `.env`.
- **Base de données** : 33 migrations Prisma versionnées, `migration_lock.toml` présent, étape `migrator` dédiée avec un service `migrate` (`restart: "no"`) dans le compose, `db:deploy` séparé de `db:migrate dev`, rôle applicatif sans `BYPASSRLS` créé par un script rejoué en CI.
- **Exécution** : `NODE_ENV=production` dans les images, journal JSON structuré en production et lisible en développement, sonde `/health` qui distingue « API éteinte » de « API debout, base injoignable ».
- **CI** : lint, typecheck, tests unitaires, migrations et e2e côté backend, avec un vrai PostgreSQL ; lint, typecheck et build côté frontend.

C'est au-dessus de ce qu'on voit habituellement à ce stade.

### Ce qui bloquerait ou compliquerait le déploiement

| # | Blocage | Gravité |
|---|---|---|
| D-01 | Next.js 16.3.0 — 4 RCE critiques non authentifiées sur la **seule surface publique** | **bloquant** |
| D-02 | `proxy-addr` critique — usurpation d'IP, donc throttle et journalisation d'IP contournables | **bloquant** |
| D-04 | `multer` — 3 DoS élevés sur tous les téléversements authentifiés | **bloquant** |
| D-03 | Tests e2e non hermétiques : écriture possible dans le stockage de production | **bloquant pour l'équipe** |
| D-16 | Aucune analyse de vulnérabilité en CI — c'est pourquoi D-01/02/04 sont passés inaperçus | élevé |
| D-16 | Aucun `docker build` en CI : une régression de Dockerfile ne se voit qu'au déploiement | élevé |
| D-15 | Image frontend sans `output: standalone` : plus lourde que nécessaire | moyen |
| D-11 | Versions de Node divergentes entre README, Docker et CI, sans `.nvmrc` ni `engines` | moyen |
| — | Pas de procédure de sauvegarde/restauration documentée pour `database-data` ni `backend-storage` | moyen |
| — | Pas de publication d'image ni de déploiement automatisé (assumé : Dokploy manuel, documenté) | accepté |

**Sur la compatibilité ascendante du schéma** : les 33 migrations sont linéaires et versionnées, mais aucune convention n'est documentée pour une migration destructive (renommage ou suppression de colonne) pendant un déploiement où l'ancienne et la nouvelle version du code coexistent brièvement. À écrire dans `docs/DEPLOYMENT.md` avant le premier déploiement à chaud.

**Verdict** : l'infrastructure est prête ; les dépendances ne le sont pas. Les quatre blocages sont des montées de version et un fichier de configuration de test — **aucun ne demande de changement d'architecture**.

---

## H. Plan d'amélioration priorisé

L'ordre compte : D-03 avant toute refactorisation (sinon les suites e2e de validation sont dangereuses), et D-14 avant D-05 et D-06 (sinon les déplacements réécrivent des chemins relatifs profonds).

### P0 — À corriger immédiatement

| # | Action | Effort |
|---|---|---|
| D-01 | Monter Next.js en `16.4.5`+ (4 RCE critiques) | 1 h + vérification |
| D-02 | Monter `@nestjs/platform-express`/Express (`proxy-addr` critique) | 1 h |
| D-04 | Monter `multer` (3 DoS élevés sur les téléversements) | 1 h |
| D-03 | Rendre la suite e2e hermétique : `setupFiles` qui force `STORAGE_DRIVER=local`, `NODE_ENV=test` et une base dédiée, avec refus de démarrer sinon | 2 h |
| D-16a | Job CI `pnpm audit --prod --audit-level high` (d'abord `allow_failure`) | 1 h |

> D-03 est à faire **en premier** : il conditionne la validation sûre de tout le reste.

### P1 — Avant de poursuivre de nouvelles fonctionnalités

| # | Action | Effort |
|---|---|---|
| D-11 | Corriger le README : lien `AUDIT.md`, arborescence `new_stack/`, versions Node 22 / PostgreSQL 17 ; ajouter `.nvmrc` et `engines` | 2 h |
| D-12 | Écrire `docs/ARCHITECTURE.md` (flux, modules, dépendances autorisées, « où ajouter une fonctionnalité ») et `CONTRIBUTING.md` | 1 j |
| D-13 | `docs/README.md` comme index ; déplacer les quatre journaux dans `docs/history/` avec en-tête de validité | 2 h |
| D-19 | Monter `nodemailer`, `zod`, `sanitize-html` | 1 h |
| D-14 | Alias de chemins backend (`@/*`, `@prisma-client`, …) + `moduleNameMapper` Jest | 3 h |
| D-05 | Déplacer `activity-log.service.ts` de `common/` vers `modules/activity-log/` ; poser la règle `common/ ⇏ modules/` | 2 h |
| D-10 | Installer Vitest + Testing Library ; premiers tests sur `src/lib/` (utilitaires purs et schémas partagés) | 1 j |
| D-18 | Remplacer `watch()` par `useWatch` dans les deux composants concernés → zéro avertissement | 30 min |
| D-16b | Job CI `docker build` des deux images (sans publication) | 2 h |

### P2 — Améliorations recommandées

| # | Action | Effort |
|---|---|---|
| D-07 | Regrouper `src/lib/` en `api/`, `actions/`, `server/`, `shared/`, `utils/` + `README.md` du dossier | 3 h |
| D-08 | Centraliser `Paginated<T>` et les entités dupliquées dans `src/lib/shared/api-types.ts` | 4 h |
| D-06 | Découper les trois services-dieu, à comportement constant, validé par les e2e existantes | 3 j |
| D-20 | Déplacer `TenantStatisticsResponse` dans `commissions/dto/` (avec D-06) | 1 h |
| D-09 | Regrouper `components/admin/` par domaine ; extraire hooks et schémas des trois plus gros composants | 2 j |
| D-15 | `output: "standalone"` + Dockerfile frontend correspondant | 3 h |
| D-12b | `@nestjs/swagger` et `/docs` hors production | 1 j |
| D-17 | Retirer `graphify-out/` du suivi Git (ou documenter son rafraîchissement) | 30 min |
| — | Découper `config/environment.ts` (585 L) en schéma + validateurs par prestataire | 2 h |
| — | Documenter la sauvegarde/restauration des volumes et la règle de migration compatible | 3 h |

### P3 — Optimisations futures

| # | Action |
|---|---|
| — | `dependency-cruiser` en CI pour **figer** les règles de dépendances de la §E (0 cycle aujourd'hui, rien ne le garantit demain) |
| — | Trivy sur les images construites |
| — | Seuil de couverture backend, puis frontend quand D-10 aura mûri |
| — | ADR rétroactifs pour les cinq décisions structurantes déjà prises |
| — | Tests de composants sur les écrans d'administration, après D-09 |
| — | Publication d'image et déploiement automatisé, si le déploiement manuel Dokploy devient un frein |
| — | `packages/shared` et workspace pnpm unifié — **seulement** si D-08 niveau 1 se révèle insuffisant |

### Outils proposés, et ce qu'ils apportent réellement

| Outil | Apport | Intégration |
|---|---|---|
| `pnpm audit --prod` | aurait détecté D-01, D-02, D-04 en quelques secondes | job CI, déjà exécuté manuellement pour cet audit |
| `dependency-cruiser` | transforme les règles de la §E en contrainte vérifiée, au lieu d'une convention orale | `.dependency-cruiser.js` + job CI. **Après** D-05, sinon la règle `common/ ⇏ modules/` échoue dès le premier jour |
| Trivy | vulnérabilités de l'image, pas seulement du `package.json` | job CI après `docker build` |
| Vitest + Testing Library | débloque l'écriture du premier test frontend (D-10) | `vitest.config.ts` + script `test` |
| `@nestjs/swagger` | documente 150+ routes à partir des DTO déjà décorés | `main.ts`, exposé hors production |
| `madge` | utile ponctuellement pour visualiser le graphe ; `dependency-cruiser` le remplace en CI | pas d'installation permanente recommandée |
| SonarQube | **non recommandé maintenant** : `tsc` strict + ESLint sont déjà au vert et couvrent l'essentiel. Le coût d'exploitation d'un serveur Sonar ne se justifierait qu'avec plusieurs équipes |

---

## I. Verdict final

| Axe | Statut | Justification |
|---|---|---|
| **Qualité de l'architecture** | **CONFORME** | Modulaire côté backend, par fonctionnalité côté frontend, flux de données unidirectionnel respecté sans exception. Hexagonal appliqué là où il paie (pilotes de paiement et de stockage), nulle part ailleurs. Zéro dépendance circulaire sur 393 fichiers. Aucune restructuration majeure nécessaire. |
| **Organisation des fichiers et dossiers** | **À AMÉLIORER** | Backend presque exemplaire, avec une exception nette (`common/activity-log.service.ts`). Frontend pénalisé par deux dossiers plats devenus trop grands — `src/lib/` (38 fichiers, cinq catégories implicites non documentées) et `components/admin/` (33 fichiers, 10 137 LOC). Corrigeable par des déplacements, sans réécriture. |
| **Séparation des responsabilités** | **À AMÉLIORER** | Excellente aux frontières : contrôleurs à 82 lignes de moyenne, relais BFF sans métier, `common/` propre à un fichier près. Insuffisante à l'intérieur de trois services (1 127, 1 122 et 677 lignes) et de onze composants d'administration qui mêlent types, validation, requêtes et rendu. |
| **Conventions et lisibilité** | **CONFORME** | Conventions explicites et réellement tenues. Commentaires qui expliquent les décisions et leurs conséquences, pas le code — la consigne de la mission est déjà appliquée. Zéro `TODO`/`FIXME`, zéro erreur `tsc`, zéro erreur ESLint, 5 avertissements corrigeables en 30 minutes. |
| **Maintenabilité** | **À AMÉLIORER** | Bonne pour un développeur expérimenté (une demi-journée de mise en route). Les trois services-dieu sont les seuls vrais points de friction du code. |
| **Facilité de reprise par un nouveau développeur** | **NON CONFORME** | Le point le plus faible du projet, et le plus facile à corriger. Les trois premières informations du README sont fausses (lien mort, arborescence obsolète, versions divergentes) ; `docs/` oppose 366 Ko de journaux redondants et périmés aux 16 Ko utiles, sans index ; `pnpm test:e2e` écrit dans le stockage de production sans avertissement ; aucune documentation d'architecture ni d'API. **Rien de cela n'est architectural** — c'est de la documentation, deux fichiers de configuration et des déplacements. |
| **Préparation au déploiement** | **À AMÉLIORER** | Infrastructure prête : Dockerfiles de qualité production, migrations versionnées, validation d'environnement au démarrage, aucun secret versionné, sondes de santé, arrêt propre, CI qui teste réellement. Mais quatre blocages à lever d'abord : 4 RCE critiques sur Next.js, `proxy-addr` critique qui compromet le throttle par IP, 3 DoS élevés sur `multer`, et une CI sans aucune analyse de vulnérabilité. |
| **Fondations de test** | **À AMÉLIORER** | Backend solide : 32 specs unitaires, 18 suites e2e (8 920 LOC) dont une dédiée à l'isolation RLS, doublures propres. Frontend à zéro, **outil de test compris** : ce n'est pas un défaut de couverture sur du code inachevé, c'est l'absence de la fondation. Et la suite e2e backend n'a aucune frontière d'environnement. |
| **Sécurité applicative** | **NON ÉVALUABLE À CE STADE** | Hors périmètre de ce rapport. Voir l'audit du 2026-10-16 ([`software-engineering-audit.md`](software-engineering-audit.md)) : 0 constat P0, 5 constats P1 sur le modèle de défaillance du pipeline de paiement, dont 4 reproduits par preuve de concept. Les montées de version P0 ci-dessus ne s'y substituent pas. |

### Conclusion

**Les fondations techniques de GeBook sont saines.** Le projet répond déjà à la plupart des exigences de la mission : architecture claire et justifiée, responsabilités identifiables, simplicité préférée à l'abstraction, décisions documentées là où elles comptent, environnements reproductibles. Les pièges explicitement visés — contrôleurs surchargés, `utils` devenu dépotoir métier, modules enchevêtrés, imports incohérents, duplication — sont **évités ou marginaux**, et le projet n'a aucune dépendance circulaire.

Les deux vrais chantiers ne touchent pas l'architecture :

1. **Lever les quatre blocages de déploiement** — trois montées de version et un fichier de configuration de test. Quelques heures de travail pour le risque le plus élevé du dépôt.
2. **Rendre le projet reprenable** — corriger le README, écrire une page d'architecture, trier `docs/`, installer un lanceur de test frontend. C'est le meilleur rapport effort/résultat disponible, et c'est ce qui sépare aujourd'hui « un bon code » de « un bon projet ».

Les refactorisations structurelles (découpage des trois services, regroupement de `src/lib/` et de `components/admin/`) sont réelles mais **ne sont pas urgentes** : elles relèvent du P2, se font à comportement constant, et sont validables par les suites e2e existantes — **une fois D-03 corrigé**.

---

*Sections A à I : audit en lecture seule, rédigé avant toute modification. La section J ci-dessous rend compte des corrections effectuées après validation.*

---

## J. Journal des corrections (2026-11-23 — 2026-11-24)

Corrections validées et appliquées. Le plan P0 est terminé, le P1 partiellement.

### J.1 — P0 : terminé

| # | Correction | Fichiers | Vérification |
|---|---|---|---|
| **D-03** | Frontière d'environnement de la suite de tests | `backend/test/support/test-env.ts` (nouveau), `backend/test/jest-e2e.json`, `backend/package.json` | **2 passes consécutives à 267/267**, 0 résidu en base, 0 appel vers R2 |
| **D-01** | Next.js `16.3.0` → `16.4.6` | `frontend/package.json` | typecheck, lint, build verts ; 4 avis **critiques** RCE + 3 élevés fermés |
| **D-02** | `proxy-addr` forcé en `^2.0.8` | `backend/package.json` (`pnpm.overrides`) | avis **critique** d'usurpation d'IP fermé |
| **D-04** | `multer` `2.2.0` → `2.5.0`, plus un override `^2.3.0` sur celui qu'embarque `@nestjs/platform-express` | `backend/package.json` | 3 avis élevés fermés ; suites de téléversement (`admin-catalog`, `library`, `preview`) vertes |
| **D-19** | `nodemailer` → `10.6.1`, `zod` → `4.6.7`, Prisma → `7.10.1` ; overrides `effect`, `fast-uri`, `source-map-js`, `body-parser` | `backend/package.json`, `frontend/package.json` | **0 avis `high`/`critical` en production** des deux côtés |
| **D-16a** | Jobs CI `security:backend` et `security:frontend`, bloquants | `.gitlab-ci.yml` | YAML validé ; `--frozen-lockfile` et `pnpm audit --prod --audit-level high` à exit 0 sur les 3 paquets |

**Avis de sécurité en production — avant / après**

| | Critiques | Élevés |
|---|---|---|
| Backend | 1 → **0** | 12 → **0** |
| Frontend | 4 → **0** | 11 → **0** |

Les trois dépendances que le rapport initial proposait de forcer dans la chaîne Prisma (`deepmerge-ts`, `mysql2`, `effect`) n'ont pas toutes eu besoin d'un override : la montée de Prisma en `7.10.1` a réglé `deepmerge-ts` et `mysql2`. Seul `effect` a gardé son épinglage exact (`3.20.0`) et a été forcé en `^3.22.1` — même majeur, et le chemin concerné (`prisma.config.ts`) est couvert par `prisma generate`, `db:deploy` et la suite e2e, tous vérifiés.

### J.2 — P1 : partiellement traité

| # | Correction | État |
|---|---|---|
| **D-18** | `watch()` → `useWatch` dans 5 composants | **fait** — ESLint frontend passe de 5 avertissements à **0 avertissement, 0 erreur** |
| **D-11** | README (3 références fausses + 2 découvertes), `.nvmrc`, `engines`, Node 24 partout | **fait** |
| **D-05** | `activity-log.service.ts` sorti de `common/` vers son module | **fait** — `common/` ne dépend plus d'aucun module, 24 appelants réécrits, 0 cycle |
| **D-10** | Vitest + Testing Library, premiers tests | **fait** — **39 tests** sur 4 fichiers, branchés sur la CI |
| **D-13** | Index `docs/README.md`, `docs/history/` | **fait** |
| **D-16b** | Jobs CI `build:backend-image` / `build:frontend-image` | **fait** |
| **D-12** | `docs/ARCHITECTURE.md` et `CONTRIBUTING.md` | **fait** — ADR et OpenAPI restent à écrire |
| D-14 | Alias de chemins backend | **non fait — décision à prendre** (voir §J.4) |

**Choix d'alignement des versions (D-11).** Le rapport proposait d'aligner sur Node 22 (celui de Docker et de la CI). La décision retenue a été l'inverse : **monter Docker et la CI en Node 24**, la version du poste de développement. Appliqué aux deux `Dockerfile` et à `.gitlab-ci.yml`, avec `.nvmrc` à `24` et `engines: { node: ">=24" }` dans les trois `package.json`. Validé par un build réel des deux images — `argon2` étant un module natif compilé, c'était le risque à lever.

Corrections de documentation apportées au README : le lien mort vers `../AUDIT.md`, l'arborescence annoncée sous `new_stack/`, le prérequis « PostgreSQL 16 » (la pile utilise PostgreSQL 17), et **deux erreurs découvertes en chemin** — le README renvoyait à `.github/workflows/ci.yml`, qui n'existe pas (la CI est `.gitlab-ci.yml`), et `schema.prisma`, trois migrations SQL et une suite e2e citaient `new_stack/AUDIT_V2_MULTI_TENANT.md`, chemin disparu avec l'ancien nom de racine. S'y ajoutent trois sections nouvelles : la frontière d'environnement de la suite e2e, la rejouabilité des tests, et un tableau justifiant chaque `pnpm.overrides` (JSON n'acceptant pas de commentaires, ces épinglages n'étaient explicables nulle part).

Les trois migrations SQL concernées ont volontairement **gardé** leur référence périmée : Prisma stocke une somme de contrôle de chaque migration appliquée, et modifier ne serait-ce qu'un commentaire ferait échouer `prisma migrate deploy` sur toute base existante. Une migration est une trace historique — la corriger n'aurait aucun bénéfice et un coût réel. Les deux autres fichiers (`schema.prisma`, `multi-tenant-rls.e2e-spec.ts`) n'ont pas cette contrainte et ont été corrigés. Vérifié après coup : `db:deploy` ne signale aucune migration en attente ni aucune divergence de somme de contrôle.

Un vérificateur de liens a été passé sur les 16 fichiers Markdown du dépôt : **42 liens relatifs, zéro cassé**.

### J.2.a — Détail de D-05, D-10 et D-13

**D-05 — `common/` redevient une feuille.** `activity-log.service.ts` et son spec ont été déplacés de `src/common/` vers `src/modules/activity-log/`, leurs imports internes recalculés, et les **24 fichiers appelants** réécrits (`../../common/activity-log.service` → `../activity-log/activity-log.service`, avec la profondeur ajustée pour `catalog/admin/`). Vérifié : plus aucun fichier de `src/common/` n'importe depuis `src/modules/`, la règle `common/ ⇏ modules/` est donc désormais vraie et pourra être figée par `dependency-cruiser`. Détection de cycles relancée : **0 cycle** sur 197 fichiers.

**D-10 — socle de test frontend.** Vitest (plutôt que Jest : aucune chaîne Babel dans le projet, esbuild lit directement le TypeScript et le JSX), avec `jsdom` et Testing Library installés d'emblée pour qu'un test de composant n'exige plus de retoucher la configuration. Scripts `test` et `test:watch` ajoutés, et `pnpm test` branché sur le job `frontend:verify`. Premiers tests sur ce qui n'a aucune dépendance réseau — **39 tests** couvrant `slugify`, `format`, `translation-form` et les fonctions pures de `cart-shared` (sous-totaux, total, regroupement par tenant en ordre de première apparition).

Un de ces tests a mis au jour un comportement qui surprend : `formatPrice("")` affiche « 0 FCFA » et non « — », parce que `Number("")` vaut `0`, valeur finie que le garde `Number.isFinite` laisse donc passer. Un prix vide se lirait « gratuit » plutôt que « inconnu ». **Sans conséquence aujourd'hui** — l'API renvoie toujours une chaîne décimale pour un prix — le code n'a donc pas été modifié, mais le comportement est verrouillé par un test commenté, à revoir si un prix devenait optionnel.

**D-13 — `docs/` triée.** Les trois journaux figés (`GEBOOK_PROGRESS.md` 181 Ko, `PAYMENT_PLATFORM_PROGRESS.md` 54 Ko, `GEBOOK_CURRENT_STATE.md` 48 Ko) sont passés sous `docs/history/`, chacun coiffé d'un en-tête nommant sa date d'instantané et renvoyant vers l'état courant. Les deux références que le **code** y faisait (`commissions.service.ts`, `seed.ts`) ont été mises à jour.

`AUDIT_V2_MULTI_TENANT.md` est resté à la racine de `docs/` contre la proposition initiale du rapport : ce n'est pas un journal d'avancement mais un document de décision, cité par deux migrations RLS et par `schema.prisma`. `GEBOOK_PROJECT_STATUS.md` y reste également, désigné comme document d'état de référence — ce qui répond à la question que posait le constat (« rien n'indique lequel fait foi »).

Le nouvel index `docs/README.md` pose la règle — racine de `docs/` = tenu à jour, `history/` = instantané daté — décrit chaque document avec ce qu'il couvre et quand le lire, recense les quatre audits, et liste explicitement ce qui manque encore.

**D-12 — architecture et contribution documentées.** Deux documents écrits, qui visent précisément les sept points d'achoppement recensés en §F pour un développeur débutant :

- **`docs/ARCHITECTURE.md`** — la vue d'ensemble et le flux unidirectionnel ; le chemin de l'authentification à travers les deux applications (le cookie vit sur l'origine du frontend, d'où les relais `app/api/*` — c'est ce qui explique la forme de plusieurs fichiers) ; le fonctionnement du contexte RLS avec le piège du `is_local` hors transaction ; le tableau des 19 modules avec leur responsabilité et leurs préfixes de route ; les fichiers d'un module ; les six guards ; les pilotes de paiement et de stockage ; la configuration qui refuse de démarrer ; les règles de dépendance ; **le §8 « où ajouter une fonctionnalité »**, en cinq recettes numérotées (route d'API, domaine métier, changement de schéma, prestataire de paiement, écran de back-office) ; et un §9 qui énonce ce que l'architecture ne fait pas *volontairement*, pour que ces absences ne soient pas défaites par méconnaissance.

  Le §5 contient le tableau qui répond directement au constat D-07 : les cinq catégories de `src/lib/`, leur marqueur, et pour chacune si elle est importable depuis un composant client — la catégorie « lecture serveur » étant la seule sans suffixe et la seule qui casse le build. Cela ne remplace pas le regroupement en dossiers (D-07, toujours à faire), mais rend le piège visible dès maintenant.

- **`CONTRIBUTING.md`** — les conventions relevées dans le dépôt, pas inventées : les quatre commandes qui décident, le modèle de branches (`feature/*` → `develop` → `main`), les Conventional Commits avec portée et sujet en français sans accents (la pratique réelle de l'historique), les hooks de pré-commit, les conventions de code, les règles de dépendance, les règles de sécurité non négociables, et les attentes sur les tests — dont la rejouabilité des suites e2e.

Restent à écrire : les ADR (le §9 d'`ARCHITECTURE.md` les recense sans les détailler) et la documentation d'API.

### J.3 — Trois défauts découverts pendant les corrections

Non vus par l'audit en lecture seule : il fallait exécuter la suite pour les faire apparaître.

**J.3.a — La CI ne pouvait pas passer la suite e2e.** `.gitlab-ci.yml` enchaînait `db:deploy` puis `test:e2e`, sans jamais `db:seed`. Or les rôles (`reader`, `author`, `admin`) ne sont créés par **aucune migration** — seul `prisma/seed.ts` les insère. Sur une base fraîche, `POST /auth/register` répond 500 (« Le rôle lecteur est absent de la base de données ») et **248 des 267 tests échouent**. Constaté en exécutant le pipeline tel qu'écrit. Corrigé par l'ajout de `pnpm run db:seed`, commenté sur place.

**J.3.b — La suite e2e n'était pas rejouable.** Trois tables référencent `users` en `ON DELETE RESTRICT` : `tenant_terms_acceptances`, `orders`, `payouts`. Ces contraintes sont des choix volontaires — on ne perd pas une trace légale ou financière en supprimant un compte. Mais les 17 suites supprimaient leurs comptes par un `prisma.user.deleteMany({ where: { email: { endsWith: … } } })` direct : dès qu'une suite avait créé une commande ou fait accepter des conditions, sa seconde exécution sur la même base échouait sur `fk_terms_acceptance_user` ou `fk_orders_user`.

Invisible en CI (conteneur PostgreSQL neuf à chaque pipeline), systématique en local à la deuxième exécution. Corrigé par `backend/test/support/reset-test-users.ts`, qui suit la chaîne réelle des contraintes relevée dans le schéma (`reader_library` / `sale_distributions` → `order_items`, `payments` → `orders`, puis `orders` / `payouts` / acceptations → `users`), substitué aux **33 appels des 17 suites**.

`preview.e2e-spec.ts` cumulait un second défaut : seule suite sans aucun nettoyage de sortie, elle laissait ses deux tenants (`preview-tenant-a`/`-b`) derrière elle, et l'exécution suivante échouait en 409 à leur création. Un `afterAll` lui a été ajouté, sur le modèle de ses 16 homologues.

**J.3.c — Deux erreurs ESLint dormantes.** Le `watch()` de React Hook Form faisait renoncer le React Compiler à compiler cinq composants (`react-hooks/incompatible-library`), ce qui **désactivait du même coup les règles en aval**. Le passage à `useWatch` a fait apparaître trois `setState` synchrones dans un `useEffect` (`react-hooks/set-state-in-effect`, règle de niveau **erreur**, donc bloquante pour `pnpm lint` et pour la CI) dans `work-list.tsx`, `author-manager.tsx` et `category-manager.tsx` — tous les trois le même motif « revenir à la page 1 quand la recherche change ». Corrigés en posant les deux états depuis l'événement plutôt que depuis un effet : une recherche est un événement, pas une synchronisation avec un système externe.

Autrement dit, D-18 n'était pas un simple nettoyage cosmétique : l'avertissement masquait des erreurs réelles.

### J.4 — Réserves et décision en attente

**D-14 (alias de chemins backend) n'a pas été appliqué, et demande votre arbitrage.** Le constat reste valable : `tsconfig.json` n'a aucun `paths`, et les modules atteignent le client Prisma par des chemins relatifs profonds (`../../generated/prisma/client`, 25 occurrences depuis `catalog` seul). Mais l'appliquer signifie réécrire les imports de la quasi-totalité des 229 fichiers du backend — un diff énorme, pour un gain de confort réel mais non fonctionnel, et qui noierait les corrections de ce lot dans le bruit.

Le rapport initial plaçait D-14 **avant** D-05 et D-06 pour éviter de réécrire deux fois les mêmes chemins. Cet argument est tombé : D-05 est fait, et ses 24 appelants ont été réécrits mécaniquement sans difficulté. Il reste donc à trancher si l'on veut ce chantier pour lui-même, et quand — de préférence seul, sur une branche dédiée, et après D-06 (découpage des services) plutôt qu'avant.

**Un test instable, préexistant.** Sur quatre exécutions complètes après correctifs, `admin-catalog.e2e-spec.ts › refuse un fichier dont le contenu ne correspond pas au format annoncé` a échoué **une fois** (500 sur une création d'auteur), et passe systématiquement lorsque la suite est exécutée seule (deux passes vérifiées). C'est une dépendance à l'état laissé par les suites précédentes, pas une régression des montées de version — les passes 1, 2 et 4 sont à 267/267, dont la passe 4 postérieure à toutes les mises à jour. **Non corrigé** : la cause demande une instrumentation du cas, et le `maxWorkers: 1` de `jest-e2e.json` rend l'ordre d'exécution reproductible mais non déterministe entre versions de Jest. À traiter avec le lot P2 sur les tests.

**`pnpm update` et `pnpm add` sont inopérants dans cet environnement** (`Cannot read properties of undefined (reading 'manifest')`, pnpm 10.33.2 — seul `pnpm install` fonctionne ; probablement lié à la clé `allowBuilds` des `pnpm-workspace.yaml`). Toutes les dépendances ont donc été ajoutées ou relevées en éditant directement `package.json` puis en relançant `pnpm install` — plus explicite de toute façon pour les planchers de sécurité, qui deviennent lisibles dans le fichier. À noter pour quiconque voudra rejouer l'opération ; une montée de pnpm réglerait probablement le problème.

**`pnpm install` échoue par intermittence sous Windows** avec `ERR_PNPM_EPERM ... lstat ... _tmp_*`. Verrou de fichier (antivirus ou indexeur), sans rapport avec le projet : une seconde exécution de la même commande aboutit.

### J.5 — Vérifications exécutées

| Vérification | Résultat |
|---|---|
| `backend: tsc --noEmit` | 0 erreur |
| `backend: eslint` | 0 erreur, 0 avertissement |
| `backend: pnpm test` (unitaires) | **298/298**, 32 suites |
| `backend: nest build` | succès |
| `backend: prisma generate` (7.10.1 + override `effect`) | succès |
| `backend: db:deploy` | 32 migrations, aucune en attente |
| `backend: pnpm test:e2e` | **267/267** (passes 1, 2 et 4) · 1 test instable en passe 3 |
| e2e, deux passes consécutives sur la même base | **267/267 chacune**, 0 résidu |
| e2e, appels vers R2/Cloudflare | **0** |
| Détection de cycles backend après D-05 | **0 cycle** sur 197 fichiers |
| `src/common/` → `src/modules/` | **aucun import** (règle `common/ ⇏ modules/` désormais vraie) |
| `frontend: tsc --noEmit` | 0 erreur |
| `frontend: eslint` | 0 erreur, 0 avertissement |
| `frontend: pnpm test` (Vitest) | **39/39**, 4 fichiers |
| `frontend: next build` | succès, 11 pages statiques générées |
| Liens relatifs des 16 fichiers Markdown | 42 vérifiés, **0 cassé** |
| `pnpm audit --prod --audit-level high` (backend et frontend) | **exit 0 des deux côtés** |
| `pnpm install --frozen-lockfile` (racine, backend, frontend) | exit 0 |
| `.gitlab-ci.yml` | YAML validé, 4 jobs |
| `docker build` des deux images sur Node 24 | succès |
| `argon2` (module natif) dans l'image backend, Node 24.22.3 | `hash` + `verify` **OK** |
| Démarrage de l'image backend, connectée à PostgreSQL | `healthy` en 5 s · `/health` → `{"status":"ok","database":"up"}` |
| Démarrage de l'image frontend, joignant l'API par l'alias `backend` | `healthy` en 5 s |
| Rendu serveur à travers les images : `/`, `/livres`, `/auteurs`, `/espaces` | **HTTP 200** sur les quatre |
| Relais BFF `/api/media/...` à travers les images | HTTP 200 |

Les images et conteneurs de vérification ont été supprimés après coup. Reste en place la base PostgreSQL jetable créée pour exécuter la suite e2e (conteneur `gebook-e2e-db`, port 15432) : utile pour rejouer les tests, supprimable par `docker rm -f gebook-e2e-db`.

**Périmètre respecté.** Aucune fonctionnalité n'a été modifiée ni ajoutée. Aucun fichier n'a été supprimé. Le frontend n'a pas été connecté au backend.

Les seules modifications de code applicatif sont les cinq composants de D-18 (`watch()` → `useWatch`, et trois `setPage(1)` déplacés d'un `useEffect` vers le gestionnaire d'événement), à comportement visible identique, plus des corrections de commentaires. Tout le reste est du test, de la configuration, de la dépendance ou de la documentation.

Cinq fichiers ont été déplacés, avec `git mv` et toutes leurs références mises à jour :

- `src/common/activity-log.service.ts` et `.spec.ts` → `src/modules/activity-log/` (D-05) ;
- `docs/GEBOOK_PROGRESS.md`, `docs/GEBOOK_CURRENT_STATE.md`, `docs/PAYMENT_PLATFORM_PROGRESS.md` → `docs/history/` (D-13).

Fichiers créés : `backend/test/support/test-env.ts`, `backend/test/support/reset-test-users.ts`, `frontend/vitest.config.mts`, `frontend/vitest.setup.ts`, quatre fichiers de test `frontend/src/lib/*.test.ts`, `docs/ARCHITECTURE.md`, `docs/README.md`, `CONTRIBUTING.md`, `.nvmrc`.

### J.6 — Verdicts révisés

Les verdicts de la §I ont été rendus avant correction. Trois ont changé ; les autres restent valables.

| Axe | Avant | Après | Ce qui a changé |
|---|---|---|---|
| **Facilité de reprise** | NON CONFORME | **À AMÉLIORER** | Les cinq références fausses du README sont corrigées, `docs/` a un index qui dit lequel fait foi, `ARCHITECTURE.md` répond à « où ajouter une fonctionnalité », `CONTRIBUTING.md` fixe les conventions, et `pnpm test:e2e` ne peut plus écrire dans un service externe. Reste à faire pour atteindre CONFORME : le regroupement de `src/lib/` et de `components/admin/` (D-07, D-09) et la documentation d'API (D-12b) — ce sont les trois derniers points d'achoppement de la §F encore ouverts. |
| **Fondations de test** | À AMÉLIORER | **CONFORME** | La suite e2e est hermétique et rejouable, la CI la sème avant de la lancer, et le frontend a un lanceur plus 39 tests branchés sur la CI. La couverture frontend reste mince — c'est attendu à ce stade, et ce n'était pas le constat : le constat était l'absence de fondation. |
| **Préparation au déploiement** | À AMÉLIORER | **CONFORME** | Les quatre blocages sont levés : zéro avis `high`/`critical` en production des deux côtés, et la CI bloque désormais sur toute reprise de dette. Les images sont construites et démarrées sous Node 24, API et frontend `healthy`, rendu serveur vérifié. Reste au rang P2 : `output: "standalone"` (D-15) et la procédure de sauvegarde des volumes. |

**Inchangés** : *Qualité de l'architecture* CONFORME, *Conventions et lisibilité* CONFORME (et désormais zéro avertissement frontend, contre cinq), *Organisation des fichiers* À AMÉLIORER (D-05 réglé, mais D-07 et D-09 restent), *Séparation des responsabilités* À AMÉLIORER (D-06, les trois services-dieu, n'a pas été touché), *Sécurité applicative* NON ÉVALUABLE dans ce périmètre.

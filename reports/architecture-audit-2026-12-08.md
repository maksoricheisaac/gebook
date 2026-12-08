# GeBook — Audit architectural, structurel et technique (décembre 2026)

- **Date** : 2026-12-08
- **Dépôt / branche** : `develop` @ `2d26ebe` **+ 345 fichiers non commités** (voir §A, risque n° 1)
- **Nature** : audit **en lecture seule**. Aucun fichier applicatif n'a été modifié. Seul ce rapport a été créé.
- **Périmètre** : architecture, organisation, séparation des responsabilités, conventions, lisibilité, documentation, reprise, préparation au déploiement, fondations de test.
- **Relation aux audits précédents** : cet audit ne refait pas [`architecture-audit.md`](architecture-audit.md) (2026-11-21, corrections au 11-24) ni [`software-engineering-audit.md`](software-engineering-audit.md) (axe exactitude des flux financiers). Il **vérifie l'état réel d'aujourd'hui**, qui est très en avance sur ce que le journal §J du rapport de novembre décrit : un second lot de refonte structurelle a été appliqué depuis, et n'est documenté nulle part.

### Outils réellement exécutés (pas de constat sans mesure)

| Outil | Commande | Résultat |
|---|---|---|
| TypeScript backend | `tsc --noEmit` | **0 erreur** |
| TypeScript frontend | `next typegen && tsc --noEmit` | **0 erreur** |
| ESLint backend | `eslint "{src,test,prisma}/**/*.ts"` | **0 erreur, 0 avertissement** |
| ESLint frontend | `eslint` | **0 erreur, 0 avertissement** |
| **dependency-cruiser** | `pnpm run lint:arch` | **0 violation** — 234 modules, 1 052 arêtes |
| Tests unitaires backend | `jest` | **298/298**, 32 suites |
| Tests frontend | `vitest run` | **65/65**, 13 fichiers |
| Build backend | `nest build && tsc-alias` | **succès** |
| Build frontend (Windows) | `next build` | **ÉCHEC reproductible** (2 passes) — panique interne Turbopack, voir D-09 |
| **Image Docker backend** | `docker build ./backend` | **succès** |
| **Image Docker frontend** | `docker build ./frontend` | **succès** (donc D-09 est local, pas applicatif) |
| Frontière `lib/server` | 58 importeurs analysés | **0 violation** depuis un composant client |
| Secrets en dépôt | `git ls-files` + balayage | **aucun** hors valeurs de développement documentées |

Mesures : backend **27 095 LOC** / 243 fichiers TS écrits à la main (hors `src/generated/`, correctement ignoré) · frontend **26 984 LOC** / 232 fichiers TS+TSX · schéma Prisma 1 349 lignes / 33 migrations · 18 suites e2e.

---

## A. Résumé exécutif

**L'architecture de GeBook est saine et n'a pas besoin d'être restructurée.** Le travail accompli depuis l'audit de novembre est réel et de bonne qualité : les services volumineux ont été scindés (`payments.service.ts` passe de ~950 à 477 lignes, avec `payment-webhook`, `payment-refund` et `payment-notifier` extraits), `src/lib/` du frontend est désormais rangé par frontière d'exécution, les composants d'administration sont regroupés par domaine, les alias de chemins backend ont été posés, et `dependency-cruiser` fige les règles de couches dans la CI. **Aucun fichier écrit à la main ne dépasse 536 lignes. Zéro `TODO`, zéro `any`, zéro `console.log`, zéro dépendance circulaire au niveau fichier.** C'est un niveau de discipline que l'on ne rencontre pas souvent.

Les risques réels ne sont donc pas des risques de conception. Ce sont, par ordre de gravité :

1. **Tout ce travail n'existe que dans le répertoire de travail.** 345 fichiers modifiés, 71 supprimés, 44 non suivis, 16 527 lignes retirées — **rien n'est commité**. Aucune CI n'a jamais vu cette architecture. Un `git checkout -- .` malheureux détruit le second lot de refonte en entier, et il n'est décrit dans aucun document. C'est, et de loin, le premier risque du dépôt : il n'est pas technique, il est de conservation.

2. **Le seed de production installe un prestataire de paiement factice, et aucun réglage ne permet de l'éviter à la première installation.** `prisma/seed.ts` n'a aucune garde sur `NODE_ENV`, insère le prestataire `fake` en `status: active, priority: 1` et pose `default_payment_provider = 'fake'`. `docker-compose.yml` met `RUN_SEED` à `true` par défaut. Or les rôles `reader`/`author`/`admin` ne viennent d'**aucune migration** — seul le seed les crée. Une première mise en production doit donc seeder, et sort avec le paiement simulé sélectionné par défaut ; la mettre à `false` sur une base vierge casse l'inscription (500). **Les deux réglages sont faux.** C'est le constat U6 de la feuille de route d'octobre, toujours ouvert, et il est désormais aggravé par la correction J.3.a qui a rendu le seed obligatoire.

3. **Deux cycles de dépendances au niveau module**, invisibles pour l'outil en place parce qu'il ne contrôle que la circularité par fichier. Une seule cause pour les deux : `tenant-context.ts` — 39 lignes, aucune dépendance propre — est une primitive transverse rangée dans un module métier.

4. **Le frontend n'a aucune barrière architecturale.** Sa règle la plus dangereuse (`lib/server/` jamais depuis un composant client) n'est écrite que dans un README. Elle est respectée aujourd'hui — j'ai vérifié les 58 importeurs — mais rien n'empêche la première violation, dont le symptôme est soit un build cassé, soit un chemin de lecture de cookie exposé.

5. **La refonte des composants est inachevée, et l'inachevé est précisément là où les suppressions ESLint se sont accumulées.** Le motif `use-<x>.ts` + `<x>.schema.ts` est posé dans 6 dossiers d'administration sur 9 ; `orders`, `team` et cinq composants de `settings` ne l'ont pas reçu — et c'est exactement là que vivent les 4 suppressions `react-hooks/set-state-in-effect`, dont une justifiée par un raisonnement erroné (D-05).

En résumé : **les fondations sont bonnes, la mise en production ne l'est pas encore, et le travail accompli n'est pas sécurisé.** Un développeur expérimenté comprend cette architecture en une demi-journée. Un débutant y arrivera aussi, à une exception près : la convention d'alias qui structure maintenant les 243 fichiers du backend n'est documentée nulle part.

---

## B. Architecture actuelle

### Arborescence réelle (vérifiée le 2026-12-08)

```text
gebook/
├── backend/                          API NestJS 11 · Prisma 7 · PostgreSQL 17
│   ├── .dependency-cruiser.cjs       règles de couches, exécutées par `lint:arch` en CI
│   ├── scripts/register-dist-paths.cjs   résolution des alias en dev (`nest start`)
│   ├── prisma/                       schema.prisma (1 349 L) · 33 migrations · seed.ts
│   ├── test/                         18 suites e2e + support/ (test-env, reset-test-users, doublures)
│   └── src/
│       ├── main.ts                   helmet, CORS, ValidationPipe, trust proxy, shutdown hooks
│       ├── app.module.ts             composition : 17 modules métier + Config + Throttler
│       ├── config/                   environment.ts (526 L, validé au démarrage) + validators/
│       ├── common/                   crypto/ · filters/ · validation/  — FEUILLE, ne dépend d'aucun module
│       ├── prisma/                   PrismaService + contexte RLS
│       ├── generated/prisma/         client généré — ignoré par git, exclu du lint et de depcruise
│       └── modules/                  17 domaines, chacun : .module · .controller · .service · dto/
├── frontend/                         Next.js 16.4.6 (App Router, Server Components par défaut)
│   ├── app/                          (site) · (admin) · (auth) · api/ (relais BFF)
│   └── src/
│       ├── components/               ui/ (20 primitives) · admin/<domaine>/ · catalog/ · layout/ …
│       ├── hooks/                    use-mobile.ts (les autres hooks sont colocalisés, voir §D-05)
│       └── lib/                      api/ · actions/ · server/ · shared/ · utils/  (+ README.md)
├── docker/                           Caddyfile · 01-app-role.sh (rôle applicatif, sans BYPASSRLS)
├── docs/                             ARCHITECTURE · DEPLOYMENT · adr/ (5) · history/ (instantanés)
├── reports/                          audits en lecture seule
└── docker-compose{,.staging,.local}.yml
```

### Responsabilités, telles qu'elles sont réellement tenues

| Couche | Responsabilité | Vérification |
|---|---|---|
| `main.ts` | amorçage et politique transverse HTTP | 84 lignes, aucune règle métier |
| `config/` | refuser de démarrer sur une configuration fausse | 5 rejets de secrets de développement en production, message explicatif pour chacun |
| `common/` | code dont tout dépend et qui ne dépend de rien | règle `common ⇏ modules` figée par depcruise, **0 violation** |
| `prisma/` | accès aux données + contexte RLS | RLS = autorité réelle, documenté ADR 003 |
| `modules/*` | un domaine métier chacun | contrôleurs minces, services spécialisés, DTO par module |
| `drivers/` | prestataires de paiement et de stockage | registre + jeton DI : ajouter un prestataire = 1 fichier + 2 entrées (OCP réel) |
| `app/api/*` | relais BFF, lecture du cookie httpOnly côté serveur | 1 implémentation générique (`bff-proxy.ts`), 5 routes la paramètrent |
| `src/lib/*` | rangé par frontière d'exécution, pas par thème | règle énoncée dans `src/lib/README.md` |

Le flux reste strictement unidirectionnel : `PostgreSQL → Prisma → service → HTTP → Next.js → écran`.

---

## C. Points conformes — à préserver tels quels

Ces éléments sont au-dessus du niveau attendu pour un projet à ce stade. Ils ne doivent pas être « améliorés ».

1. **La validation d'environnement au démarrage** (`config/environment.ts`). Chaque secret de développement est refusé en production avec un message qui explique *la conséquence*, pas la règle : « Une notification de paiement pourrait alors être forgée par quiconque connaît le dépôt. » La clé de chiffrement est vérifiée pour sa longueur réelle (32 octets, hex ou base64), et `STORAGE_DRIVER=r2` exige ses quatre identifiants — « un mauvais réglage de stockage doit être détecté au démarrage, pas au premier téléversement ». C'est exactement la bonne conception.

2. **La frontière d'environnement de la suite de tests** (`test/support/test-env.ts`). Neutralise par valeur — et non par confiance — tout ce qui peut sortir du processus : R2, SMTP, ClamAV, les quatre prestataires de paiement, Turnstile. Explique pourquoi une chaîne vide et non `delete` (`@nestjs/config` réapprovisionnerait la clé depuis le fichier). Avertit sur quelle base la suite va écrire au lieu de deviner par le nom. C'est un harnais de test écrit par quelqu'un qui a déjà été mordu, et qui l'écrit.

3. **Le motif pilote + registre des paiements.** `PaymentsModule` le dit lui-même : « Aucun autre fichier ne change : ni le service, ni les contrôleurs, ni le frontend. » Les registres pay-in et payout sont indépendants. Un prestataire absent du code mais présent en base donne un 503 et non un 400 — erreur de serveur, pas du client. Raisonnement juste, et commenté.

4. **Les deux Dockerfiles.** Multi-étapes, étape `migrator` séparée qui garde les dépendances de développement là où elles sont nécessaires, `prod-deps` élaguées, utilisateur non root, `HEALTHCHECK`, `WORKDIR` justifié par le comportement de `LocalStorageDriver`. L'en-tête explique les trois contraintes qui dictent la forme du fichier (`argon2` natif → glibc, `prisma generate` avant `nest build`, migrations → devDeps). Les deux images se construisent : je l'ai vérifié.

5. **La CI.** `lint → lint:arch → typecheck → build → unit → db:deploy → db:seed → e2e`, puis `pnpm audit --prod` bloquant, puis construction des deux images, puis Trivy sur les images. Le rôle PostgreSQL applicatif est créé par *le même script* que Compose, jamais dupliqué en SQL inline. Les commentaires expliquent pourquoi chaque garde existe, en citant le constat qui l'a motivée.

6. **`DEPLOYMENT.md`** couvre ce que la plupart des projets oublient : sauvegarde et restauration (avec recréation du rôle applicatif), sauvegarde du stockage fichiers, et la discipline **Expand / Contract** pour des migrations rétro-compatibles.

7. **La qualité des commentaires.** Ils expliquent des décisions, jamais le code. `tenant-context.ts` distingue son rôle de celui de `RlsContext`. `cart-provider.tsx` note que l'événement `storage` ne se déclenche jamais sur l'onglet émetteur — « pas de boucle ». Les trois migrations SQL ont volontairement gardé une référence périmée parce que Prisma en stocke la somme de contrôle. C'est de la documentation utile.

8. **Les 5 ADR** (`docs/adr/`) existent désormais, dont `001-no-repository-layer` qui justifie une absence — la bonne façon d'empêcher qu'on la « corrige » par méconnaissance.

---

## D. Problèmes identifiés

### D-01 — P0 — 345 fichiers de refonte architecturale non commités

- **Où** : racine du dépôt. `git status` : 269 modifiés, 71 supprimés, 5 ajoutés, 44 non suivis. `git diff --shortstat` : 345 fichiers, +3 414 / −16 527.
- **Problème** : le second lot de refonte (scission des services, alias backend, regroupement de `src/lib/`, regroupement des composants d'administration, `dependency-cruiser`, hooks colocalisés) n'existe que dans le répertoire de travail. Le dernier commit, `2d26ebe`, ne le contient pas. Le journal §J de l'audit de novembre ne le décrit pas non plus : il s'arrête avant.
- **Pourquoi c'est grave** : trois conséquences distinctes. (a) **Perte** — une seule commande destructive, un `git stash drop`, un reset, et des jours de travail disparaissent sans trace ni description. (b) **Aucune validation** — tout ce qui est vert dans ce rapport est vert *sur cette machine*. La CI n'a jamais exécuté cette architecture ; les 44 fichiers non suivis n'existent, par définition, pour personne d'autre. (c) **Irreprenable** — un développeur qui clone le dépôt aujourd'hui obtient l'architecture *d'avant*, et toute la documentation qu'il lira (`ARCHITECTURE.md` §5, `src/lib/README.md`, ADR 002) décrira une arborescence qu'il n'a pas.
- **Correction** : commiter avant toute autre action, en lots thématiques et non en un seul commit fourre-tout — par exemple : (1) alias de chemins backend + `scripts/` + configurations Jest ; (2) scission des services backend ; (3) regroupement de `src/lib/` ; (4) regroupement des composants d'administration + hooks colocalisés ; (5) `dependency-cruiser` + CI ; (6) documentation (`docs/adr/`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, `src/lib/README.md`). Puis pousser la branche et laisser le pipeline se prononcer. **Tant que ce n'est pas fait, aucune autre correction de ce rapport ne doit être entreprise** — elle s'ajouterait à un diff déjà ingérable.

### D-02 — P0 — Le seed installe le paiement factice en production, et aucun réglage ne l'évite

- **Où** : `backend/prisma/seed.ts:118-130` (prestataire `fake`), `:279-283` (`default_payment_provider = 'fake'`) ; `docker-compose.yml:114` (`RUN_SEED: ${RUN_SEED:-true}`), `:146` (commande du migrateur).
- **Problème** : le seed n'a **aucune garde sur `NODE_ENV`** (vérifié : la seule occurrence du mot « production » dans le fichier est dans un texte de commentaire). Il insère `code: 'fake'` avec `status: ProviderStatus.active`, `priority: 1`, `supportsRefund: true`, `supportsPayout: true`, et pose le réglage `default_payment_provider` à `'fake'`. En production, `RUN_SEED` vaut `true` par défaut.
- **Pourquoi c'est un problème, et pourquoi il n'a pas de solution par configuration** : la correction J.3.a a établi que les rôles `reader`/`author`/`admin` ne sont créés par aucune migration — seul le seed les insère, et sans eux `POST /auth/register` répond 500. Donc :
  - `RUN_SEED=true` (défaut) sur une première installation ⇒ la boutique démarre avec le **paiement simulé actif et sélectionné par défaut**, plus le tenant de démonstration « Mampouya Éditions » et son catalogue.
  - `RUN_SEED=false`, comme `DEPLOYMENT.md` le recommande « une fois le vrai catalogue en place », sur une base vierge ⇒ **aucun rôle, inscription cassée**.

  Le seed mélange trois natures de données que rien n'oblige à voyager ensemble : des **données de référence** indispensables (rôles, catégories), de la **configuration de plateforme** (réglages, catalogue des prestataires) et des **données de démonstration** (tenant, œuvres, pilote `fake`).
- **Conséquence** : pas une porte dérobée exploitable à distance — `FakePaymentDriver.parseWebhook` exige une signature HMAC valide (`fake-payment.driver.ts:128-131`) et `validateEnvironment` interdit en production le secret de développement, donc un tiers ne peut pas forger un succès. La conséquence réelle est double : **une boutique qui ne peut pas encaisser** (le pilote `fake` n'a pas d'état à interroger, son `verify()` renvoie `failed` en dur, `fake-payment.driver.ts:84-94`), et un **libellé « Paiement simulé (développement) » visible du client**. À quoi s'ajoute le risque d'intégrité le jour où `PAYMENT_WEBHOOK_SECRET` fuite, puisque le pilote reste monté.
- **Correction** : scinder le seed en trois commandes — `db:seed:reference` (rôles, catégories : **toujours**, production incluse), `db:seed:config` (réglages, prestataires réels uniquement, `default_payment_provider` laissé non défini plutôt que faux), `db:seed:demo` (tenant, catalogue, `fake` — refusé si `NODE_ENV=production`). Puis, dans `PaymentsModule`, ne pas enregistrer `FakePaymentDriver`/`FakePayoutDriver` quand `NODE_ENV=production` (fabrique conditionnelle), ce qui transforme une erreur de configuration en 503 explicite au lieu d'un paiement fictif. Mettre `RUN_SEED` à l'écart de cette décision : le migrateur appelle `reference` inconditionnellement et `demo` selon le drapeau.

### D-03 — P1 — Deux cycles de dépendances au niveau module, non détectés par l'outil en place

- **Où** : `backend/src/modules/activity-log/activity-log.service.ts:7-8` et `admin-activity-log.controller.ts:7-9` → `@modules/tenants/*` ; `tenants/distribution-terms.service.ts:3`, `team.service.ts:12` → `@modules/activity-log/*`. Et : `tenants/tenant-settings.controller.ts:19-21` → `@modules/commissions/*` ; `commissions/revenue-statistics.service.ts:9` → `@modules/tenants/tenant-context`.
- **Problème** : `activity-log ↔ tenants` et `commissions ↔ tenants` sont des cycles au niveau des modules. `dependency-cruiser` les laisse passer : sa règle `no-circular` travaille au niveau **fichier**, et les deux cycles passent par des fichiers différents dans chaque sens. La règle `no-infra-to-modules` ne couvre que `common|config|prisma → modules`. **Rien ne contraint `modules/A → modules/B`.**
- **Cause unique** : `tenant-context.ts` (39 lignes) n'importe que `TenantMemberRole` depuis le client Prisma. Il ne contient qu'une interface et trois tableaux de rôles. Ce n'est pas du domaine « tenants » : c'est une primitive de multi-tenance, importée par **6 modules** (`activity-log`, `catalog`, `commissions`, `payouts`, `preview`, `tenants`) dans 21 fichiers. Elle est rangée dans un module métier, donc tout module qui a besoin du *type* hérite d'une dépendance vers le *domaine*.
- **Conséquence** : un cycle de modules bloque l'extraction ou le test isolé de l'un ou l'autre, et c'est le genre de couplage qui se resserre silencieusement. Surtout, il est invisible : l'outil répond « 0 violation » et donne un faux sentiment de sécurité.
- **Correction** : déplacer `tenant-context.ts` vers `src/common/tenancy/tenant-context.ts` (il est pur, il y a sa place, et `common/` reste une feuille). Déplacer de même `tenants/guards/tenant-access.guard.ts` et `tenants/decorators/current-tenant.decorator.ts` si leur dépendance est du même ordre — à vérifier avant. Le cycle `activity-log ↔ tenants` disparaît entièrement ; `commissions ↔ tenants` se réduit à une direction légitime (`tenants` consomme les statistiques de `commissions`). Puis **ajouter une règle depcruise** qui interdit à un module d'importer un autre module hors de ce qui est déclaré, ou au minimum une règle `no-module-cycles` sur `^src/modules/([^/]+)/` — sans quoi le constat reviendra.

### D-04 — P1 — Le frontend n'a aucune barrière architecturale exécutable

- **Où** : `frontend/` — absence de `.dependency-cruiser.cjs` et de script `lint:arch` ; la règle est énoncée dans `frontend/src/lib/README.md` (« **Ne jamais importer depuis un composant client** »).
- **Problème** : le backend fige ses règles de couches dans un outil branché sur la CI ; le frontend, qui a exactement le même besoin et une règle bien plus dangereuse, ne les énonce qu'en prose. J'ai vérifié les 58 fichiers qui importent `lib/server/` : **aucun n'est un composant client**. La règle est donc tenue — par la discipline seule.
- **Conséquence** : la première violation est soit une erreur de build obscure (`next/headers` dans un bundle client), soit, si elle passe, un chemin de lecture du cookie de session déplacé du serveur vers le navigateur. C'est précisément la frontière que l'architecture BFF existe pour tenir (ADR 005).
- **Correction** : ajouter `frontend/.dependency-cruiser.cjs` avec au minimum : `lib/server/ ⇏ depuis un fichier marqué "use client"`, `lib/shared/ et lib/utils/ ⇏ lib/server/ et ⇏ lib/api/` (l'isomorphe ne doit dépendre de rien d'orienté), `lib/utils/ ⇏ lib/shared/` (la pureté ne remonte pas), `components/ui/ ⇏ lib/api/ et ⇏ lib/actions/` (une primitive ne connaît pas le réseau), `no-circular`. Brancher sur `lint:arch` et sur le job `frontend:verify`.

### D-05 — P1 — Refonte des composants inachevée, et suppressions ESLint à justification erronée

- **Où** : `frontend/src/components/admin/orders/` et `team/` (aucun `use-*.ts`, aucun `*.schema.ts`) ; `settings/` (5 composants sur 9 sans hook extrait). Suppressions : `admin/orders/order-list.tsx:76`, `admin/settings/activity-log-manager.tsx:48`, `admin/works/featured-works-manager.tsx:47`, `author/author-revenue-chart-section.tsx:42`.
- **Problème** : le motif `<domaine>/use-<x>.ts` + `<x>.schema.ts` + composant est établi dans 6 dossiers d'administration sur 9 — c'est une bonne convention, et les schémas extraits sont testés (6 des 13 fichiers de test). Les trois dossiers restés en arrière sont exactement ceux où les suppressions se sont installées. Et la justification de l'une d'elles est fausse :

  ```
  order-list.tsx:74-78
    // Un changement de recherche ou de filtre doit revenir à la page 1 : voir
    // le même raisonnement dans `work-list.tsx`.
    useEffect(() => {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- même idiome que `cart-provider.tsx`
      setPage(1);
    }, [statusFilter, search]);
  ```

  `work-list.tsx:75-76` fait **l'inverse** — `setSearch(value); setPage(1);` depuis le gestionnaire d'événement, sans effet et sans suppression. C'est la correction appliquée en novembre (J.3.c), pour la raison énoncée alors : « une recherche est un événement, pas une synchronisation avec un système externe ». Le commentaire invoque donc un raisonnement qui conclut au contraire de ce que le code fait. Et l'idiome cité, `cart-provider.tsx:50-54`, est un cas authentiquement différent : hydratation depuis `localStorage`, c'est-à-dire une vraie synchronisation avec un système externe, le seul endroit où la règle doit céder. La chaîne de justifications se mord la queue : `activity-log-manager` cite `order-list`, qui cite `cart-provider`.
- **Conséquence** : un `setState` dans un effet provoque un second rendu et, ici, une requête réseau jetée à chaque changement de filtre. Plus grave pour la maintenance : la règle qui avait révélé de vrais défauts en novembre est maintenant désactivée par copie, avec un motif qui a l'air sérieux. C'est ainsi qu'une règle utile meurt.
- **Correction** : appliquer le motif de `work-list.tsx` aux trois suppressions de pagination (`order-list`, `activity-log-manager`, `featured-works-manager`) — poser les deux états depuis l'événement. Examiner `author-revenue-chart-section.tsx:42` séparément (suppression nue, sans motif). Puis étendre le motif `use-<x>.ts` à `orders/`, `team/` et aux cinq composants de `settings/` restants, pour que la convention soit vraie partout plutôt qu'à deux tiers.

### D-06 — P2 — Les alias de chemins sont déclarés dans trois fichiers, en trois syntaxes, et documentés nulle part

- **Où** : `backend/tsconfig.json:18-24` (5 alias, cibles `src/*`) ; `backend/package.json` section `jest.moduleNameMapper` (les 5, cibles `<rootDir>/*` avec `rootDir: "src"`) ; `backend/test/jest-e2e.json:7-12` (les 5, cibles `<rootDir>/../src/*`). Plus la résolution d'exécution en deux mécanismes distincts : `tsc-alias` pour `dist/` (build), `scripts/register-dist-paths.cjs` pour `nest start` (dev).
- **Problème** : ajouter un alias demande trois modifications dans trois syntaxes avec trois racines relatives différentes. Oublier la troisième donne une erreur qui n'apparaît qu'à l'exécution de la suite e2e, et dont le message ne dit pas que la cause est une configuration de Jest. Et surtout : **aucun document ne mentionne `@modules/`, `@common/`, `@prisma-client` ou `@/`** — j'ai cherché dans `README.md`, `CONTRIBUTING.md` et tout `docs/` : zéro occurrence. Ces alias structurent désormais les imports de 243 fichiers.
- **Conséquence** : c'est le point de reprise le plus coûteux du dépôt pour un nouveau venu. Il voit `@modules/...` partout, ne trouve pas d'explication, et devra deviner seul la convention, le fait que `tsc-alias` est indispensable au build (sans lui `dist/` ne démarre pas) et pourquoi `start` porte un `-r` que `start:prod` n'a pas.
- **Correction** : remplacer les deux `moduleNameMapper` manuels par `pathsToModuleNameMapper` de `ts-jest`, alimenté par `tsconfig.json` — une seule source de vérité. Documenter la convention dans `docs/ARCHITECTURE.md` : la table des 5 alias, la règle (`@modules/` pour franchir une frontière de module, relatif à l'intérieur d'un module — c'est la pratique réelle du code), et les deux mécanismes de résolution avec ce que chacun sert.

### D-07 — P2 — Documents désormais en contradiction avec le code

- **Où et quoi** :
  - `CONTRIBUTING.md:100` — « Vérifiées à la main aujourd'hui, à figer par `dependency-cruiser` ». L'outil est configuré, branché sur `lint:arch` et **bloquant en CI**. La phrase décourage de s'y fier alors qu'elle est la garantie.
  - `.gitlab-ci.yml:1-4` — l'en-tête annonce « Pas de build ni de publication d'image », puis le fichier définit `build:backend-image`, `build:frontend-image` et deux analyses Trivy. La partie « ni publication » reste vraie ; « pas de build » est faux.
  - `README.md:1` — « GeBook — nouvelle stack » : titre d'époque de migration, pour un projet qui est désormais *la* stack.
  - `docs/ARCHITECTURE.md` — à jour pour le regroupement de `src/lib/` (§5, renvoi au README du dossier), mais muet sur les alias backend (voir D-06).
- **Pourquoi c'est un problème** : ce dépôt a fait le choix — rare et payant — de documenter ses décisions. Une documentation qui se désynchronise est pire qu'absente : elle fait prendre des décisions fausses avec assurance. Et une règle annoncée comme « à la main » sera traitée comme facultative.
- **Correction** : les quatre retouches sont mécaniques. Faire passer, dans le même geste, le vérificateur de liens relatifs utilisé en novembre (42 liens, 0 cassé à l'époque) ; j'ai vérifié les chemins cités par le README : aucun lien mort, les trois chemins inexistants (`database/schema.sql`, `packages/shared`, `repositories/`) sont des références volontaires à un schéma MySQL historique, à un paquet hypothétique et à une couche explicitement refusée.

### D-08 — P2 — Testing Library est installée et aucun composant n'est rendu

- **Où** : `frontend/` — 13 fichiers de test, 65 tests, **0 import de `@testing-library`** (vérifié).
- **Problème** : les 65 tests portent sur des fonctions pures et des schémas de validation (`slugify`, `format`, `cart-shared`, `order-transitions`, `bff-proxy`, 6 schémas Zod). C'est le bon endroit pour commencer, et les schémas extraits des composants sont une vraie réussite. Mais `jsdom` et Testing Library ont été installés en novembre « pour qu'un test de composant n'exige plus de retoucher la configuration » — et aucun n'a été écrit. Les ~10 000 lignes du back-office n'ont aucune couverture de rendu ni d'interaction.
- **Conséquence** : les défauts les plus probables de ce frontend sont des défauts d'état d'interface — un filtre qui ne remet pas la pagination à zéro, un formulaire qui se soumet deux fois, un état d'erreur qui ne s'affiche pas. Aucun test actuel ne peut les voir. D-05 en est l'illustration : c'est ESLint, et non un test, qui a signalé le problème de `order-list`.
- **Correction** : viser 3 ou 4 tests de composant sur les parcours à état, pas une campagne de couverture — par exemple : `order-list` (changer le filtre remet à la page 1 et ne tire qu'une requête), `payment-panel` (états en attente / échec / succès), `cart-client` (quantités et sous-totaux), `work-editor` (un champ invalide bloque la soumission). Choisir ces quatre-là parce qu'ils encodent des règles, et non parce qu'ils sont gros.

### D-09 — P2 — `next build` échoue de façon reproductible sur ce poste Windows

- **Où** : `frontend/` — `pnpm run build`, deux exécutions consécutives, même échec. `FATAL: An unexpected Turbopack error occurred` → `[project]/app/globals.css [app-client] (css)` → `evaluate_webpack_loader` → `creating new process` → `node process exited before we could connect to it with exit code: 0`.
- **Diagnostic** : **ce n'est pas un défaut du code.** Turbopack panique en lançant le sous-processus Node qui exécute le chargeur PostCSS ; l'échec est dans l'outil, pas dans la feuille de style. Je l'ai confirmé par élimination : `docker build ./frontend` — qui exécute le même `next build` sous Linux — **réussit**, et `tsc --noEmit`, `eslint` et les 65 tests passent. J'ai aussi vérifié la piste la plus évidente, l'import `@import "shadcn/tailwind.css"` de `globals.css:3` : il résout correctement (`shadcn@4.17.0` exporte bien `./tailwind.css`, le fichier existe — il était seulement masqué par le lien symbolique pnpm).
- **Conséquence** : pas de risque de production, puisque le chemin de déploiement réel est l'image Docker et qu'elle se construit. Mais `pnpm build` ne peut pas servir de garde locale sur ce poste, et le symptôme — une panique illisible pointant un fichier CSS sain — fera perdre des heures à qui le rencontrera sans cette note.
- **Correction** : ne rien changer au code. Consigner le contournement dans `README.md` (section Tests/Qualité) : vérifier le build par `docker build ./frontend`, la CI s'en charge par ailleurs. Si le build local est jugé nécessaire, les pistes utiles sont dans cet ordre — vider `.next/`, essayer `next build --webpack` pour contourner Turbopack, vérifier un verrou d'antivirus sur le dossier (le dépôt note déjà des `ERR_PNPM_EPERM` intermittents sous Windows, même famille de cause).

### D-10 — P3 — Points mineurs, groupés

| # | Où | Constat | Correction |
|---|---|---|---|
| a | `config/environment.ts:445-494` | Cinq blocs `if (NODE_ENV === production && X === DÉFAUT_DEV)` quasi identiques, alors que le motif « extraire un validateur » existe déjà (`validators/feexpay-env.validator.ts`) et n'a pas été appliqué ici. | Table `[clé, valeurDév, conséquence]` parcourue en boucle, ou `validators/production-secrets.validator.ts`. Gain : ajouter un secret devient une ligne. |
| b | `lib/server/bff-proxy.ts:80-88` | La liste blanche d'en-têtes de réponse ne laisse passer que `content-type` par défaut ; `set-cookie` et les en-têtes de cache sont silencieusement jetés. | Sans effet aujourd'hui (l'authentification passe par les Server Actions). Documenter la limite dans le JSDoc : c'est un piège pour la première route proxifiée qui aura besoin d'y poser un cookie. |
| c | `vitest.config.mts` | `jsdom` recréé 13 fois, **76 % des 24,5 s** de la suite — Vitest le signale lui-même. | `pool: 'vmThreads'` (conserve l'isolation par fichier). |
| d | `.gitattributes` | Ne fige `eol=lf` que pour `*.sh`, `Dockerfile`, `*.yml`. Avec `core.autocrlf=true`, git avertit sur ~90 fichiers TS/TSX. Bénin (le dépôt reste en LF, vérifié : `pagination.tsx` → 1 ligne modifiée, pas de réécriture complète), mais bruyant et dépendant de la configuration locale de chacun. | Ajouter `* text=auto eol=lf` pour rendre le comportement indépendant du poste. |
| e | `drivers/feexpay-payment.driver.ts:179`, `drivers/openpay-payment.driver.ts:161`, `admin/settings/tenant-dashboard.tsx:71` | Suppressions ESLint nues, sans motif — alors que toutes les autres du dépôt en portent un (bonne pratique tenue partout ailleurs). | Ajouter le motif après `--`, ou retirer la suppression. |

---

## E. Architecture cible

**L'architecture cible est l'architecture actuelle.** Il n'y a pas de restructuration à proposer : le découpage modulaire du backend, la séparation par frontière d'exécution du frontend et le flux unidirectionnel sont adaptés à la taille du projet et cohérents avec l'écosystème (NestJS modulaire, Next.js App Router). Ajouter une couche — hexagonale, ports/adaptateurs, repositories — coûterait de l'indirection sans rien résoudre, et `docs/adr/001-no-repository-layer.md` a déjà tranché cette question avec de bons arguments.

Les seuls déplacements justifiés sont ceux qui suppriment un cycle ou rendent une règle exécutable :

```text
backend/src/
├── common/                      FEUILLE — ne dépend d'aucun module. Règle figée par depcruise.
│   ├── crypto/ filters/ validation/
│   └── tenancy/                 ← NOUVEAU (D-03)
│       └── tenant-context.ts    ← déplacé depuis modules/tenants/
│                                   À y placer : les primitives de multi-tenance pures — types,
│                                   constantes de rôles, et les guards/décorateurs transverses si
│                                   leur dépendance est du même ordre (à vérifier avant de bouger).
│                                   À ne PAS y placer : toute règle propre au domaine « tenants »
│                                   (création d'espace, équipe, conditions de distribution) —
│                                   elle reste dans modules/tenants/.
├── config/  prisma/  generated/ inchangés
└── modules/<domaine>/           inchangé — 17 domaines, un dossier chacun
                                 À y placer : .module.ts (dépendances déclarées), contrôleurs
                                 (HTTP uniquement), services (règles du domaine), dto/.
                                 À ne PAS y placer : un type dont un autre module a besoin —
                                 s'il est pur, il monte dans common/ ; sinon, il s'expose par
                                 le service et se déclare dans le .module.ts.

frontend/
├── .dependency-cruiser.cjs      ← NOUVEAU (D-04) : rend exécutable ce que src/lib/README.md énonce
└── src/
    ├── lib/{api,actions,server,shared,utils}/   inchangé — rangé par frontière d'exécution
    └── components/admin/<domaine>/              inchangé, mais à COMPLÉTER (D-05)
                                 Motif cible, déjà vrai dans 6 dossiers sur 9 :
                                   <x>.schema.ts     validation + ses tests
                                   use-<x>.ts        requêtes, mutations, état de liste
                                   <x>-manager.tsx   rendu et composition
                                 À étendre à orders/, team/ et aux 5 composants de settings/.

backend/prisma/
└── seed/                        ← NOUVEAU (D-02) : scission du seed en trois natures
    ├── reference.ts             rôles, catégories — TOUJOURS, production incluse
    ├── config.ts                réglages, prestataires réels ; pas de default_payment_provider faux
    └── demo.ts                  tenant, catalogue, pilote fake — refusé si NODE_ENV=production
```

---

## F. Analyse de la maintenabilité

**Pour un développeur expérimenté : bonne.** Les conventions sont régulières, les responsabilités lisibles au nom du fichier, les commentaires expliquent les décisions. Les signaux objectifs sont excellents : aucun fichier écrit à la main au-delà de 536 lignes, 0 `any`, 0 `console.log`, 0 `TODO`/`FIXME`, 0 cycle de fichiers, et des suppressions ESLint presque toutes motivées. Compter une demi-journée de lecture pour être autonome, et les 5 ADR raccourcissent nettement la phase « pourquoi est-ce fait comme ça ».

**Pour un débutant disposant de bases : correcte, avec deux marches hautes.** `docs/ARCHITECTURE.md` fait un travail inhabituel et précieux — le §8 « où ajouter une fonctionnalité » donne cinq recettes numérotées, et le §9 énonce ce que l'architecture ne fait **pas** volontairement, ce qui protège les absences réfléchies. Les deux marches sont : (1) la convention d'alias, qui saute aux yeux dans chaque fichier et n'est expliquée nulle part (D-06) ; (2) le fait que l'arborescence documentée n'est pas celle qu'il obtiendra en clonant (D-01).

**Les obstacles à l'évolution, par ordre de coût réel :**

| Obstacle | Coût |
|---|---|
| D-01 — le travail n'est pas commité | bloquant : il n'y a pas de base de départ partagée |
| D-06 — alias non documentés, déclarés 3 fois | élevé : première friction de tout nouveau venu, et piège à chaque alias ajouté |
| D-03 — cycles de modules | moyen : freine l'extraction, et l'outil dit « 0 violation » |
| D-05 — convention vraie à deux tiers | moyen : le lecteur ne sait pas quel motif est le bon |
| D-04 / D-08 — règles et tests manquants côté frontend | moyen : rien ne rattrape une régression d'interface |

**Ce qui rend ce projet facile à reprendre, et qu'il faut préserver :** les commentaires qui justifient. `main.ts` explique pourquoi `rawBody` existe (sans lui aucune signature de webhook n'est recalculable). Le Dockerfile explique pourquoi `bookworm-slim` et pas Alpine. `test-env.ts` explique pourquoi une chaîne vide et non `delete`. Un repreneur n'a pas à redécouvrir ces raisons — c'est exactement ce qui fait la différence entre un code lisible et un code reprenable.

---

## G. Analyse de la Deployment Readiness

**Le chemin de déploiement fonctionne : je l'ai exécuté.** Les deux images Docker se construisent sans erreur. C'est l'élément le plus important de cette section, et il est vert.

| Axe | État | Détail |
|---|---|---|
| Séparation des environnements | **CONFORME** | dev / staging / production distincts, trois fichiers Compose autonomes, `PAYMENT_ENV` forcé en `sandbox` sur le staging |
| Variables d'environnement | **CONFORME** | validées au démarrage, refus explicatif ; `.env.docker.example` et `.env.staging.example` commentés |
| Secrets | **CONFORME** | aucun secret commité (vérifié sur l'index git) ; `.dockerignore` exclut `.env.*` des deux côtés ; les seules valeurs en dur sont des défauts de développement refusés en production |
| Dockerfiles | **CONFORME** | multi-étapes, non root, healthcheck, `prod-deps` élaguées, étape `migrator` séparée, contraintes documentées |
| Images construites | **CONFORME** | `docker build ./backend` et `./frontend` : succès tous les deux |
| Arrêt propre | **CONFORME** | `app.enableShutdownHooks()` dans `main.ts` |
| Logs | **CONFORME** | `ConsoleLogger` en JSON si production, lisible sinon ; aucun `console.log` dans le code |
| Mode développement en production | **CONFORME** | Swagger désactivé si production ; `APP_DEBUG=true` + `NODE_ENV=production` refusé au démarrage |
| Migrations | **CONFORME** | `migrate deploy` dans un conteneur dédié avant redémarrage de l'API ; discipline Expand/Contract documentée |
| Sauvegardes / restauration | **CONFORME** | dump et restauration documentés, y compris la recréation du rôle applicatif ; stockage fichiers couvert |
| Isolation multi-tenant | **CONFORME** | RLS PostgreSQL, rôle applicatif sans `SUPERUSER` ni `BYPASSRLS`, même script en CI et en Compose |
| CI/CD | **CONFORME** (validation) | lint, lint:arch, typecheck, build, unit, migrate, seed, e2e, `pnpm audit --prod` bloquant, build des images, Trivy |
| **Initialisation de la base** | **NON CONFORME** | **D-02** : aucune valeur de `RUN_SEED` n'est correcte à la première installation — `true` installe le paiement factice par défaut, `false` casse l'inscription faute de rôles |
| **Ce qui est déployé** | **NON CONFORME** | **D-01** : l'architecture auditée ici n'est pas celle du dépôt. Un déploiement depuis `develop` livre l'état d'avant la refonte |
| Déploiement automatisé | **À AMÉLIORER** | assumé : déploiement manuel via Dokploy (prod) ou Compose (staging), documenté. Acceptable à ce stade ; les images étant déjà construites et scannées en CI, la publication vers un registre est un petit pas |
| Vérification locale du build frontend | **À AMÉLIORER** | **D-09** : impossible sur ce poste Windows ; sans effet sur la production (Docker/Linux réussit) |

**Les deux seuls vrais blocages sont D-01 et D-02, et ni l'un ni l'autre n'est architectural** — l'un est un commit, l'autre une scission de script de seed. Tout le reste de la chaîne de déploiement est au niveau professionnel attendu.

---

## H. Plan d'amélioration priorisé

Les efforts sont des ordres de grandeur (±50 %) en jours-ingénieur pour quelqu'un qui connaît la base de code. Risque de régression : **F**aible · **M**oyen · **É**levé.

### P0 — à faire avant toute autre chose

| # | Action | Effort | Risque |
|---|---|---|---|
| **D-01** | Commiter les 345 fichiers en 6 lots thématiques, pousser, laisser la CI se prononcer. **Rien d'autre ne commence avant.** | 0,5 j | F |
| **D-02** | Scinder `seed.ts` en `reference` / `config` / `demo` ; ne pas enregistrer les pilotes `fake` si `NODE_ENV=production` ; retirer le `default_payment_provider='fake'` du chemin de production ; adapter le migrateur Compose et la CI. | 1,5 j | M (touche l'amorçage et le choix de prestataire) |

### P1 — avant de poursuivre de nouvelles fonctionnalités

| # | Action | Effort | Risque |
|---|---|---|---|
| **D-03** | Déplacer `tenant-context.ts` vers `common/tenancy/` (21 fichiers à réécrire mécaniquement) ; ajouter une règle depcruise contre les cycles de modules. | 0,5 j | F (imports seuls, le compilateur couvre) |
| **D-04** | `dependency-cruiser` côté frontend + `lint:arch` + job CI. | 0,5 j | F |
| **D-05** | Corriger les 4 suppressions `set-state-in-effect` sur le motif de `work-list.tsx` ; étendre `use-<x>.ts` à `orders/`, `team/` et aux 5 composants de `settings/`. | 2 j | M (comportement d'interface réel) |

### P2 — améliorations recommandées

| # | Action | Effort | Risque |
|---|---|---|---|
| **D-06** | `pathsToModuleNameMapper` pour les deux configurations Jest ; documenter la convention d'alias dans `ARCHITECTURE.md`. | 0,5 j | F |
| **D-07** | Les 4 retouches documentaires (`CONTRIBUTING.md:100`, en-tête CI, titre README, alias) + vérificateur de liens. | 0,5 j | F |
| **D-08** | 3 ou 4 tests de composant sur les parcours à état. | 1,5 j | F |
| **D-09** | Consigner le contournement du build local dans le README. | 0,25 j | F |

### P3 — optimisations futures

| # | Action | Effort |
|---|---|---|
| D-10a | Table ou validateur pour les 5 rejets de secrets de production. | 0,25 j |
| D-10b | Documenter la limite de la liste blanche d'en-têtes du BFF. | 0,1 j |
| D-10c | `pool: 'vmThreads'` pour Vitest (−76 % de temps de suite). | 0,1 j |
| D-10d | `* text=auto eol=lf` dans `.gitattributes`. | 0,1 j |
| D-10e | Motiver les 3 suppressions ESLint nues. | 0,1 j |
| — | Publication des images vers un registre + déploiement automatisé (quand le besoin se posera). | 2 j |
| — | Le test e2e instable relevé en novembre (`admin-catalog` › format non conforme) reste à instrumenter. | 1 j |

**Total P0 + P1 : environ 5 jours** pour lever les deux blocages de déploiement et les trois constats structurels.

---

## I. Verdict final

| Axe | Statut | Argument |
|---|---|---|
| **Qualité de l'architecture** | **CONFORME** | Découpage modulaire adapté à la taille réelle, flux unidirectionnel sans exception, pilotes de paiement et de stockage réellement ouverts à l'extension (ajouter un prestataire = 1 fichier + 2 entrées), RLS comme autorité d'isolation, configuration qui refuse de démarrer. Aucune couche superflue, et les absences sont argumentées en ADR. Aucune restructuration nécessaire. |
| **Organisation des fichiers et dossiers** | **CONFORME** | Chaque dossier a une responsabilité nommable. `common/` est une feuille vérifiée par outil. `src/lib/` est rangé par frontière d'exécution plutôt que par thème — le bon critère pour Next.js. Aucun fichier écrit à la main au-delà de 536 lignes. Aucun dossier `utils` fourre-tout : `lib/utils/` ne contient que des fonctions pures, et c'est vrai, pas déclaratif. |
| **Séparation des responsabilités** | **À AMÉLIORER** | Très bonne au backend — contrôleurs minces, services scindés par préoccupation, DTO par module. Deux réserves : `tenant-context.ts` crée deux cycles de modules (D-03), et la convention de séparation du frontend n'est tenue que dans 6 dossiers d'administration sur 9 (D-05). |
| **Maintenabilité** | **À AMÉLIORER** | Les signaux objectifs sont excellents (0 `any`, 0 `TODO`, 0 cycle de fichiers, 363 tests verts, commentaires qui justifient). Ce qui empêche le CONFORME : les alias qui structurent 243 fichiers ne sont documentés nulle part et déclarés trois fois (D-06), et une règle ESLint utile est désactivée par copie avec un motif erroné (D-05). |
| **Facilité de reprise** | **À AMÉLIORER** | `ARCHITECTURE.md` (§8 « où ajouter une fonctionnalité », §9 « ce qu'on ne fait pas »), `CONTRIBUTING.md`, 5 ADR et un index `docs/` : c'est beaucoup mieux que la moyenne. Deux obstacles concrets subsistent : un clone ne donne pas l'architecture décrite (D-01), et quelques documents affirment le contraire du code (D-07). |
| **Préparation au déploiement** | **À AMÉLIORER** | Images construites et vérifiées, non root, healthchecks, migrations en conteneur dédié, Expand/Contract, sauvegardes, RLS, CI complète jusqu'à Trivy. Mais une première mise en production n'a **aucun réglage correct** de `RUN_SEED` (D-02), et ce qui serait déployé aujourd'hui n'est pas ce qui a été audité (D-01). Deux corrections ciblées, pas un chantier. |
| **Fondations de test** | **À AMÉLIORER** | 298 tests unitaires + 18 suites e2e avec une frontière d'environnement exemplaire, et 65 tests frontend sur les fonctions pures et les schémas : le socle est là et il est sain. Manque la couche où ce frontend échouera réellement — l'état d'interface (D-08). |
| **Sécurité de conception** | **CONFORME** | Validation stricte des entrées (`whitelist` + `forbidNonWhitelisted`), cookie `httpOnly` jamais exposé au JavaScript navigateur, CORS en liste explicite, corps brut conservé pour les signatures de webhook, chemins du relais BFF encodés, rôle base de données sans `BYPASSRLS`, secrets de développement refusés en production, `pnpm audit --prod` et Trivy bloquants en CI. |

### Appréciation d'ensemble

GeBook est un projet **bien conçu, construit avec méthode, et dont les fondations techniques n'ont pas besoin d'être refaites**. Le second lot de refonte a réglé la plupart des constats structurels de novembre — scission des services, alias, regroupement de `src/lib/`, barrière architecturale backend, hooks et schémas colocalisés — et l'a fait proprement : tout est vert, mesuré, et les deux images se construisent.

Le paradoxe de cet audit est que **le risque principal n'est pas dans le code mais dans son statut** : la meilleure version de cette architecture n'est ni commitée, ni validée par une CI, ni décrite dans un document. C'est un travail de qualité professionnelle qui tient à un répertoire de travail. Le premier geste à poser n'est pas une correction, c'est un commit.

Vient ensuite le seul vrai défaut de conception restant, et il est précis : **le seed mélange données de référence indispensables et données de démonstration**, ce qui rend une première mise en production fausse dans les deux sens. Trois fichiers à écrire.

Le reste — un fichier de 39 lignes à déplacer, un outil à dupliquer côté frontend, une convention à finir d'appliquer, une table d'alias à documenter — relève de la finition, pour environ cinq jours au total.

---

## Annexe — Ce que cet audit n'a pas couvert

- **L'exactitude des flux financiers** (paiements, commandes, commissions, retraits) : traitée par [`software-engineering-audit.md`](software-engineering-audit.md) et [`critical-flows-analysis.md`](critical-flows-analysis.md) du 2026-10-16. **Les corrections U1–U5, U7 et D1–D9 de [`remediation-roadmap.md`](remediation-roadmap.md) restent ouvertes** — j'ai vérifié U6 (paiement factice en production) parce qu'il croise la préparation au déploiement, et il est toujours ouvert. Les autres n'ont pas été re-vérifiés et ne doivent pas être considérés comme réglés.
- **La suite e2e** n'a pas été exécutée dans le cadre de cet audit (elle écrit en base ; les 18 suites et leur frontière d'environnement ont été lues, pas jouées). Les 298 tests unitaires et les 65 tests frontend, eux, ont été exécutés.
- **Les performances** sous charge, et le comportement réel des prestataires de paiement en sandbox.
- **L'accessibilité** et la revue d'interface du frontend.
- **Le graphe de connaissance** `graphify-out/` date du 2026-08-25 : périmé pour un dépôt qui a changé de forme deux fois depuis, utilisé seulement pour l'orientation initiale. À régénérer après le commit de D-01.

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

> **État au 2026-12-08, après la phase de correction.** Les deux blocages P0 de ce
> rapport sont corrigés et poussés : **D-01** (428 fichiers en 7 lots, `2d26ebe..0ef7a62`)
> et **D-02** (`9f02677`). Le diagnostic de D-02 s'est révélé **partiellement faux** à
> la correction, et le défaut réel était plus grave : voir la rectification en D-02 et
> le journal §J. Deux constats nouveaux sont nés de ce travail — **D-11** (privilège
> résiduel du conteneur de migration) et **D-12** (le pipeline de CI n'est exécuté par
> personne, ce que ce rapport affirmait à tort) — **tous deux corrigés depuis**, ainsi
> que **D-03**. Les points 1 à 3 ci-dessous sont donc historiques ; ils sont conservés
> tels quels, car un rapport qui se réécrit après coup ne vaut plus rien comme trace.
>
> **Les douze constats sont corrigés.** D-05 et D-08 ont été traités dans cet
> ordre : les 27 tests de composant d'abord, l'extension du motif `use-<x>.ts`
> ensuite, pour ne pas refactoriser 2 700 lignes sans filet. Le filet a servi —
> les 12 tests des deux composants refactorisés passent sans modification. Voir
> §J.7.
>
> **Six des diagnostics de ce rapport se sont révélés inexacts à la correction**
> (D-02 sur la nature du défaut, D-03 sur lequel des deux cycles tomberait, D-12 sur
> l'existence d'une CI active, D-04 sur l'expressibilité de la règle, D-10a sur la
> nature du défaut, D-10e sur son ampleur). Chacun porte sa rectification à côté du
> texte d'origine, et le journal §J dit où prévu et réel divergent. C'est la mesure qui
> a tranché, jamais la relecture.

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

### D-01 — P0 — ✅ **RÉSOLU** (7 commits, `2d26ebe..0ef7a62`) — 345 fichiers de refonte architecturale non commités

- **Où** : racine du dépôt. `git status` : 269 modifiés, 71 supprimés, 5 ajoutés, 44 non suivis. `git diff --shortstat` : 345 fichiers, +3 414 / −16 527.
- **Problème** : le second lot de refonte (scission des services, alias backend, regroupement de `src/lib/`, regroupement des composants d'administration, `dependency-cruiser`, hooks colocalisés) n'existe que dans le répertoire de travail. Le dernier commit, `2d26ebe`, ne le contient pas. Le journal §J de l'audit de novembre ne le décrit pas non plus : il s'arrête avant.
- **Pourquoi c'est grave** : trois conséquences distinctes. (a) **Perte** — une seule commande destructive, un `git stash drop`, un reset, et des jours de travail disparaissent sans trace ni description. (b) **Aucune validation** — tout ce qui est vert dans ce rapport est vert *sur cette machine*. La CI n'a jamais exécuté cette architecture ; les 44 fichiers non suivis n'existent, par définition, pour personne d'autre. (c) **Irreprenable** — un développeur qui clone le dépôt aujourd'hui obtient l'architecture *d'avant*, et toute la documentation qu'il lira (`ARCHITECTURE.md` §5, `src/lib/README.md`, ADR 002) décrira une arborescence qu'il n'a pas.
- **Correction** : commiter avant toute autre action, en lots thématiques et non en un seul commit fourre-tout — par exemple : (1) alias de chemins backend + `scripts/` + configurations Jest ; (2) scission des services backend ; (3) regroupement de `src/lib/` ; (4) regroupement des composants d'administration + hooks colocalisés ; (5) `dependency-cruiser` + CI ; (6) documentation (`docs/adr/`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, `src/lib/README.md`). Puis pousser la branche et laisser le pipeline se prononcer. **Tant que ce n'est pas fait, aucune autre correction de ce rapport ne doit être entreprise** — elle s'ajouterait à un diff déjà ingérable.

### D-02 — P0 — ✅ **RÉSOLU** (`9f02677`) — Le seed écrasait la configuration administrable à chaque déploiement

- **Où** : `backend/prisma/seed.ts:118-130` (prestataire `fake`), `:279-283` (`default_payment_provider = 'fake'`) ; `docker-compose.yml:114` (`RUN_SEED: ${RUN_SEED:-true}`), `:146` (commande du migrateur).
- **Problème** : le seed n'a **aucune garde sur `NODE_ENV`** (vérifié : la seule occurrence du mot « production » dans le fichier est dans un texte de commentaire). Il insère `code: 'fake'` avec `status: ProviderStatus.active`, `priority: 1`, `supportsRefund: true`, `supportsPayout: true`, et pose le réglage `default_payment_provider` à `'fake'`. En production, `RUN_SEED` vaut `true` par défaut.
- **Pourquoi c'est un problème, et pourquoi il n'a pas de solution par configuration** : la correction J.3.a a établi que les rôles `reader`/`author`/`admin` ne sont créés par aucune migration — seul le seed les insère, et sans eux `POST /auth/register` répond 500. Donc :
  - `RUN_SEED=true` (défaut) sur une première installation ⇒ la boutique démarre avec le **paiement simulé actif et sélectionné par défaut**, plus le tenant de démonstration « Mampouya Éditions » et son catalogue.
  - `RUN_SEED=false`, comme `DEPLOYMENT.md` le recommande « une fois le vrai catalogue en place », sur une base vierge ⇒ **aucun rôle, inscription cassée**.

  Le seed mélange trois natures de données que rien n'oblige à voyager ensemble : des **données de référence** indispensables (rôles, catégories), de la **configuration de plateforme** (réglages, catalogue des prestataires) et des **données de démonstration** (tenant, œuvres, pilote `fake`).
- **Conséquence** : pas une porte dérobée exploitable à distance — `FakePaymentDriver.parseWebhook` exige une signature HMAC valide (`fake-payment.driver.ts:128-131`) et `validateEnvironment` interdit en production le secret de développement, donc un tiers ne peut pas forger un succès. La conséquence réelle est double : **une boutique qui ne peut pas encaisser** (le pilote `fake` n'a pas d'état à interroger, son `verify()` renvoie `failed` en dur, `fake-payment.driver.ts:84-94`), et un **libellé « Paiement simulé (développement) » visible du client**. À quoi s'ajoute le risque d'intégrité le jour où `PAYMENT_WEBHOOK_SECRET` fuite, puisque le pilote reste monté.
- **⚠️ Rectification du diagnostic ci-dessus, établie à la correction** : deux de ses affirmations étaient fausses, et la correction proposée était inadaptée.
  - **Le seed ne contient plus aucune donnée de démonstration.** Le commit `41b7489` (« stop seeding a demo tenant ») les avait déjà supprimées, ainsi que la migration `remove_seed_demo_tenant`. Ni « Mampouya Éditions » ni son catalogue n'existent dans le fichier, qui ne compte plus que 407 lignes. **La scission en `reference` / `config` / `demo` n'avait donc plus d'objet** : la faire aurait été exactement le découpage sans justification que la mission interdit. Ce sont les commentaires de `docker-compose.yml` et de `DEPLOYMENT.md`, restés en arrière, qui m'avaient induit en erreur — et c'est le fichier qui fait foi.
  - **Modifier `PaymentsModule` était inutile.** `PaymentsService.resolveProvider()` (`payments.service.ts:447`) refuse tout prestataire dont le statut n'est pas `active`, y compris lorsqu'un appel le demande explicitement ; et `simulate()` est déjà interdit en production (`:388-393`). Une ligne inactive en base ferme donc la route de bout en bout. Conditionner l'injection du pilote aurait ajouté une fabrique pour un résultat déjà obtenu.
- **Le défaut réel, plus grave, mis au jour en lisant le fichier** : le seed et le back-office se disputent les **mêmes colonnes**. `update: provider` réécrivait exactement les sept champs que possède `AdminPaymentProvidersService` — `status` (`:213`), `environment`, `supports*`, `priority` (`:139`) — et `update: setting` réécrivait `settingValue`, dont `default_payment_provider` (`:148`). Le service `migrator` rejouant le seed à chaque `up`, **chaque déploiement annulait silencieusement les décisions du Superadmin**. Ce n'était pas un défaut d'hygiène d'amorçage mais une perte de configuration de production récurrente.
- **Démonstration, sur une base PostgreSQL 17 jetable, en `NODE_ENV=production`** : configuration posée (cinetpay `active`/`production`/priorité 1, `fake` inactif, défaut `cinetpay`, `site_name` personnalisé), puis seed rejoué.

  | | `cinetpay` | `fake` | défaut | `site_name` |
  |---|---|---|---|---|
  | Configuration posée | `production`, p.1 | `inactive` | `cinetpay` | `Editions Mampouya` |
  | Ancien seed rejoué | **`sandbox`, p.5** | **`active`** | **`fake`** | **`GeBook`** |
  | Nouveau seed rejoué | `production`, p.1 | `inactive` | `cinetpay` | `Editions Mampouya` |

- **Correction appliquée** — une règle unique, documentée en tête de `seed.ts`, qui résout les deux problèmes sans créer un seul fichier : **le seed crée les lignes de référence, mais ne met à jour que les colonnes qu'aucun administrateur ne peut modifier.** L'identité d'un prestataire (`name`, `driver`) et la description d'un réglage (`valueType`, `isPublic`) appartiennent au code ; l'état d'exploitation et la valeur appartiennent au back-office. S'y ajoutent deux gardes de production : `fake` semé `inactive`, et `default_payment_provider` pas semé du tout — tant qu'aucun prestataire n'est désigné, `defaultProviderCode()` lève le 503 explicite déjà écrit, et refuser un paiement vaut mieux que l'encaisser sur un pilote de simulation.
- **Le dilemme `RUN_SEED` se dissout** : vérifié sur une installation de production neuve, le seed pose ses 3 rôles, 5 catégories et 4 jeux de conditions, laisse `fake` inactif et ne désigne aucun prestataire par défaut. `true` devient la valeur correcte en toutes circonstances, et c'est ainsi que les lignes de référence d'une nouvelle version arrivent en base. `false` n'est plus qu'une sortie de secours.

### D-03 — P1 — ✅ **RÉSOLU** (`c75b99b`) — Deux cycles au niveau module, non détectés par l'outil en place

- **Où** : `backend/src/modules/activity-log/activity-log.service.ts:7-8` et `admin-activity-log.controller.ts:7-9` → `@modules/tenants/*` ; `tenants/distribution-terms.service.ts:3`, `team.service.ts:12` → `@modules/activity-log/*`. Et : `tenants/tenant-settings.controller.ts:19-21` → `@modules/commissions/*` ; `commissions/revenue-statistics.service.ts:9` → `@modules/tenants/tenant-context`.
- **Problème** : `activity-log ↔ tenants` et `commissions ↔ tenants` sont des cycles au niveau des modules. `dependency-cruiser` les laisse passer : sa règle `no-circular` travaille au niveau **fichier**, et les deux cycles passent par des fichiers différents dans chaque sens. La règle `no-infra-to-modules` ne couvre que `common|config|prisma → modules`. **Rien ne contraint `modules/A → modules/B`.**
- **« Cause unique » : faux, et c'est la correction qui l'a montré** (voir la rectification en fin de constat). La cause est unique pour `commissions`, pas pour `activity-log`. Le reste du paragraphe est exact : `tenant-context.ts` (39 lignes) n'importe que `TenantMemberRole` depuis le client Prisma. Il ne contient qu'une interface et trois tableaux de rôles. Ce n'est pas du domaine « tenants » : c'est une primitive de multi-tenance, importée par **6 modules** (`activity-log`, `catalog`, `commissions`, `payouts`, `preview`, `tenants`) dans 21 fichiers. Elle est rangée dans un module métier, donc tout module qui a besoin du *type* hérite d'une dépendance vers le *domaine*.
- **Conséquence** : un cycle de modules bloque l'extraction ou le test isolé de l'un ou l'autre, et c'est le genre de couplage qui se resserre silencieusement. Surtout, il est invisible : l'outil répond « 0 violation » et donne un faux sentiment de sécurité.
- **Correction appliquée** : `tenant-context.ts` → `src/common/tenancy/tenant-context.ts`, et `current-tenant.decorator.ts` avec lui — vérifié, il ne dépend que de ce type et de Nest, il suit donc sans frais. 21 fichiers, 31 imports réécrits. `tenant-access.guard.ts` **reste** dans `modules/tenants/` : il injecte `TenantContextService`, qui lit la base ; le déplacer ferait dépendre `common/` d'un module, ce que `no-infra-to-modules` interdit à juste titre.
- **⚠️ Rectification : ce constat s'est trompé sur les deux cycles, et dans le sens inverse de ce qu'il annonçait.** Il prédisait la disparition d'`activity-log ↔ tenants` et la simple réduction de `commissions ↔ tenants`. Mesuré après correction, c'est l'exact contraire — **2 cycles → 1** :

  | Cycle | Arêtes `→ tenants` avant | Après le déplacement |
  |---|---|---|
  | `commissions ↔ tenants` | `tenant-context` seul | **disparu** |
  | `activity-log ↔ tenants` | `tenant-context` (×4), `current-tenant.decorator`, `tenant-access.guard`, `tenants.module` | **subsiste** (garde + module) |

- **Mais le cycle restant n'est pas de même nature, et le mesurer l'a établi** : les deux sens portent sur des **fichiers disjoints**. `tenants` dépend d'`activity-log.service` pour écrire une entrée d'audit (`team.service.ts`, `distribution-terms.service.ts`) ; en retour, seule la surface de lecture du back-office — `admin-activity-log.{controller,module}` — dépend de `tenants` pour son garde d'accès. `dependency-cruiser` confirme **zéro cycle au niveau fichier**, et Nest n'en voit aucun au démarrage. C'est un artefact de la granularité « dossier », pas un couplage réel. Il est toléré et documenté avec sa raison dans `ALLOWED`, en tête du script de contrôle. Le lever demanderait de sortir la surface d'administration dans son propre dossier de module : deux fichiers à déplacer, décision laissée ouverte.
- **La règle proposée n'était pas exprimable comme décrite, vérifié** : `no-circular` travaille sur le graphe de fichiers, et `--collapse` est une transformation d'**affichage** appliquée *après* l'évaluation des règles — testé en ligne de commande **et** déclaré dans `options` : dans les deux cas « 0 violation » sur un graphe réduit qui contient pourtant le cycle. D'où `backend/scripts/check-module-cycles.mjs`, enchaîné dans `lint:arch`, qui lit ce graphe réduit sur son entrée standard et le vérifie lui-même. Quelques lignes, aucun couplage à l'API de l'outil (v18 est ESM pur, sans export CJS).
- **Vérifié dans les deux sens** — un contrôle qui ne déclenche jamais ne prouve rien : il passe sur l'état actuel (54 modules, 1 paire tolérée), et il **échoue** sur un cycle réel injecté volontairement (`files ↔ tenants`), avec un message qui nomme la cause habituelle et où ranger la primitive.
- `CONTRIBUTING.md` annonçait ces règles « vérifiées à la main aujourd'hui, à figer par `dependency-cruiser` » — ce que D-07 relevait. Elles sont désormais bloquantes, et la section le dit, en expliquant pourquoi `lint:arch` enchaîne deux contrôles dont aucun ne couvre l'autre. `docs/ARCHITECTURE.md` décrit `common/tenancy/` et la règle de rangement des primitives partagées.

### D-04 — P1 — ✅ **RÉSOLU** (`dbc715c`, `4c0f20b`, `c797f06`) — Le frontend n'a aucune barrière architecturale exécutable

- **Où** : `frontend/` — absence de `.dependency-cruiser.cjs` et de script `lint:arch` ; la règle est énoncée dans `frontend/src/lib/README.md` (« **Ne jamais importer depuis un composant client** »).
- **Problème** : le backend fige ses règles de couches dans un outil branché sur la CI ; le frontend, qui a exactement le même besoin et une règle bien plus dangereuse, ne les énonce qu'en prose. J'ai vérifié les 58 fichiers qui importent `lib/server/` : **aucun n'est un composant client**. La règle est donc tenue — par la discipline seule.
- **Conséquence** : la première violation est soit une erreur de build obscure (`next/headers` dans un bundle client), soit, si elle passe, un chemin de lecture du cookie de session déplacé du serveur vers le navigateur. C'est précisément la frontière que l'architecture BFF existe pour tenir (ADR 005).
- **Correction** : ajouter `frontend/.dependency-cruiser.cjs` avec au minimum : `lib/server/ ⇏ depuis un fichier marqué "use client"`, `lib/shared/ et lib/utils/ ⇏ lib/server/ et ⇏ lib/api/` (l'isomorphe ne doit dépendre de rien d'orienté), `lib/utils/ ⇏ lib/shared/` (la pureté ne remonte pas), `components/ui/ ⇏ lib/api/ et ⇏ lib/actions/` (une primitive ne connaît pas le réseau), `no-circular`. Brancher sur `lint:arch` et sur le job `frontend:verify`.
- **Correction appliquée** : les cinq règles sont en place et bloquantes (254 modules, 1 176 dépendances, 0 violation). **Une rectification au constat ci-dessus** : la règle la plus importante — `"use client" ⇏ lib/server/` — **n'est pas exprimable en `dependency-cruiser`**, ni d'ailleurs en ESLint. Elle dépend de la directive `"use client"`, c'est-à-dire du *contenu* d'un fichier, qu'aucune règle de dépendance ne peut lire. Je l'avais annoncée comme une simple ligne de configuration ; elle a demandé `frontend/scripts/check-client-server-boundary.mjs`, qui remonte le graphe depuis chacun des 91 composants clients.
  - Ce script a d'abord signalé **21 violations, toutes fausses** : elles passaient par `lib/actions/`. Un composant client qui importe une Server Action est du Next.js correct — le compilateur y substitue un appel distant. Le parcours s'arrête donc aux 6 frontières `"use server"`, et ignore les imports de type, effacés à la compilation.
  - Chaque contrôle a été vérifié dans les deux sens : passant sur l'arbre réel, et échouant sur une violation injectée volontairement.
  - Les règles sont documentées dans `CONTRIBUTING.md`, qui ne décrivait que le backend.

### D-05 — P1 — ✅ **RÉSOLU** (`18b697a`, puis l'extension du motif) — Refonte des composants inachevée, et suppressions ESLint à justification erronée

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
- **Correction appliquée, première moitié** : les quatre suppressions ont disparu. `order-list`, `activity-log-manager` et `featured-works-manager` posent désormais les deux états depuis le gestionnaire d'événement, comme `work-list.tsx`. `author-revenue-chart-section` était un cas différent, examiné séparément comme annoncé : trois états (`isLoading`, `isError`, `timeseries`) qui pouvaient se contredire ont été remplacés par une union discriminée `ChartState`, ce qui supprime la cause au lieu de la suppression.
- **Seconde moitié, traitée après D-08 — et c'était un choix de séquence, pas un report** : étendre `use-<x>.ts` + `<x>.schema.ts` à `orders/`, `team/` et aux cinq composants de `settings/` touche environ 2 700 lignes. Sans test de rendu, c'eût été une réécriture à l'aveugle. Les tests de D-08 ont servi de filet, et ils ont rempli leur office : `order-list` (4 tests) et `profile-manager` (8 tests) passent sans modification après refactorisation.
  - **Résultat** : 467 lignes retirées des composants pour 121 ajoutées, le reste parti dans des fichiers testables. `orders/` reçoit un `.types.ts` plutôt qu'un `.schema.ts` — aucun de ses écrans ne porte de formulaire, et c'est le choix qu'avaient déjà fait `payments/` et `payouts/`.
  - **Deux extractions valent plus que la mise en forme.** Le simulateur de revenus était de l'arithmétique en ligne ; la règle qu'il encode n'est pas commutative — la commission s'applique au net **après** frais de paiement, pas au prix brut. Sur 10 000 FCFA à 3 % et 15 %, l'auteur reçoit 8 245 et non 8 200 : 45 FCFA par vente, dans le mauvais sens pour lui. Un test la fixe désormais, avec l'identité `prix = frais + commission + revenu auteur`. Et `buildEconomicSettingsPayload` porte la règle du brief §4 — un champ vide est omis, jamais envoyé comme chaîne vide ni comme zéro : le test distingue explicitement « 0 jour, décidé » de « pas encore décidé », ce qu'un test de vérité (`if (value)`) aurait silencieusement perdu.
  - `buildQuery` était recopié à l'identique dans les deux tableaux de bord, pour la même paire de requêtes à un préfixe d'URL près : `useStatisticsDashboard` les réunit.
  - **`activity-log-manager` est laissé tel quel, et c'est une décision assumée.** Une seule requête, aucun formulaire, et sa seule règle — un 403 n'est pas une erreur de chargement — est déjà explicite et locale. En extraire un hook ajouterait un fichier et une indirection sans rien résoudre. Le contrôle du 403 n'existe qu'ici côté client : en faire un helper partagé serait spéculatif. Appliquer le motif ici aurait été le multiplier, pas l'étendre.
  - `shell/` reste hors périmètre : c'est de la mise en page, sans domaine de données.

### D-06 — P2 — ✅ **RÉSOLU** (`80bd0f0`, `c797f06`) — Les alias de chemins sont déclarés dans trois fichiers, en trois syntaxes, et documentés nulle part

- **Où** : `backend/tsconfig.json:18-24` (5 alias, cibles `src/*`) ; `backend/package.json` section `jest.moduleNameMapper` (les 5, cibles `<rootDir>/*` avec `rootDir: "src"`) ; `backend/test/jest-e2e.json:7-12` (les 5, cibles `<rootDir>/../src/*`). Plus la résolution d'exécution en deux mécanismes distincts : `tsc-alias` pour `dist/` (build), `scripts/register-dist-paths.cjs` pour `nest start` (dev).
- **Problème** : ajouter un alias demande trois modifications dans trois syntaxes avec trois racines relatives différentes. Oublier la troisième donne une erreur qui n'apparaît qu'à l'exécution de la suite e2e, et dont le message ne dit pas que la cause est une configuration de Jest. Et surtout : **aucun document ne mentionne `@modules/`, `@common/`, `@prisma-client` ou `@/`** — j'ai cherché dans `README.md`, `CONTRIBUTING.md` et tout `docs/` : zéro occurrence. Ces alias structurent désormais les imports de 243 fichiers.
- **Conséquence** : c'est le point de reprise le plus coûteux du dépôt pour un nouveau venu. Il voit `@modules/...` partout, ne trouve pas d'explication, et devra deviner seul la convention, le fait que `tsc-alias` est indispensable au build (sans lui `dist/` ne démarre pas) et pourquoi `start` porte un `-r` que `start:prod` n'a pas.
- **Correction** : remplacer les deux `moduleNameMapper` manuels par `pathsToModuleNameMapper` de `ts-jest`, alimenté par `tsconfig.json` — une seule source de vérité. Documenter la convention dans `docs/ARCHITECTURE.md` : la table des 5 alias, la règle (`@modules/` pour franchir une frontière de module, relatif à l'intérieur d'un module — c'est la pratique réelle du code), et les deux mécanismes de résolution avec ce que chacun sert.
- **Correction appliquée** : les deux `moduleNameMapper` manuels sont remplacés par `pathsToModuleNameMapper` lisant `tsconfig.json`. `backend/test/jest-e2e.json` est supprimé ; `jest.config.cjs` est la configuration de base et `jest-e2e.config.cjs` n'en redéfinit que ce qui diffère réellement — le `testRegex`, le délai de 30 s, l'exécution en série. La section `jest` de `package.json` disparaît. Les trois déclarations deviennent une. Vérifié : 298 tests unitaires **et les 267 tests e2e** passent sur la configuration dérivée. `docs/ARCHITECTURE.md` porte désormais la table des cinq alias, la règle d'usage et les trois mécanismes de résolution.
  - **À noter** : cette correction a nécessité d'**exécuter la suite e2e, ce qui ne l'avait jamais été dans l'histoire du dépôt** (voir J.4). Un contrôle qu'on remanie sans l'avoir vu passer une fois n'est pas vérifié.

### D-07 — P2 — ✅ **RÉSOLU** (4 points sur 4) — Documents en contradiction avec le code

- **Où et quoi** :
  - `CONTRIBUTING.md:100` — « Vérifiées à la main aujourd'hui, à figer par `dependency-cruiser` ». L'outil est configuré, branché sur `lint:arch` et **bloquant en CI**. La phrase décourage de s'y fier alors qu'elle est la garantie.
  - `.gitlab-ci.yml:1-4` — l'en-tête annonce « Pas de build ni de publication d'image », puis le fichier définit `build:backend-image`, `build:frontend-image` et deux analyses Trivy. La partie « ni publication » reste vraie ; « pas de build » est faux. **Et le fichier entier n'est jamais exécuté** : voir D-12, constat postérieur à ce tableau.
  - `README.md:1` — « GeBook — nouvelle stack » : titre d'époque de migration, pour un projet qui est désormais *la* stack.
  - `docs/ARCHITECTURE.md` — à jour pour le regroupement de `src/lib/` (§5, renvoi au README du dossier), mais muet sur les alias backend (voir D-06).
- **Pourquoi c'est un problème** : ce dépôt a fait le choix — rare et payant — de documenter ses décisions. Une documentation qui se désynchronise est pire qu'absente : elle fait prendre des décisions fausses avec assurance. Et une règle annoncée comme « à la main » sera traitée comme facultative.
- **Correction** : les quatre retouches sont mécaniques. Faire passer, dans le même geste, le vérificateur de liens relatifs utilisé en novembre (42 liens, 0 cassé à l'époque) ; j'ai vérifié les chemins cités par le README : aucun lien mort, les trois chemins inexistants (`database/schema.sql`, `packages/shared`, `repositories/`) sont des références volontaires à un schéma MySQL historique, à un paquet hypothétique et à une couche explicitement refusée.
- **Correction appliquée** : `CONTRIBUTING.md:100` ne décrit plus les règles comme vérifiées à la main. L'en-tête de `.gitlab-ci.yml` est rectifié, et le fichier est désormais conservé explicitement comme trace d'une forge inactive (D-12). Le titre du README ne dit plus « nouvelle stack ». `docs/ARCHITECTURE.md` documente les alias. Le quatrième point, la table des alias, relevait de D-06 et est traité avec lui.

### D-08 — P2 — ✅ **RÉSOLU** (`f732a38`) — Testing Library est installée et aucun composant n'est rendu

- **Où** : `frontend/` — 13 fichiers de test, 65 tests, **0 import de `@testing-library`** (vérifié).
- **Problème** : les 65 tests portent sur des fonctions pures et des schémas de validation (`slugify`, `format`, `cart-shared`, `order-transitions`, `bff-proxy`, 6 schémas Zod). C'est le bon endroit pour commencer, et les schémas extraits des composants sont une vraie réussite. Mais `jsdom` et Testing Library ont été installés en novembre « pour qu'un test de composant n'exige plus de retoucher la configuration » — et aucun n'a été écrit. Les ~10 000 lignes du back-office n'ont aucune couverture de rendu ni d'interaction.
- **Conséquence** : les défauts les plus probables de ce frontend sont des défauts d'état d'interface — un filtre qui ne remet pas la pagination à zéro, un formulaire qui se soumet deux fois, un état d'erreur qui ne s'affiche pas. Aucun test actuel ne peut les voir. D-05 en est l'illustration : c'est ESLint, et non un test, qui a signalé le problème de `order-list`.
- **Correction** : viser 3 ou 4 tests de composant sur les parcours à état, pas une campagne de couverture — par exemple : `order-list` (changer le filtre remet à la page 1 et ne tire qu'une requête), `payment-panel` (états en attente / échec / succès), `cart-client` (quantités et sous-totaux), `work-editor` (un champ invalide bloque la soumission). Choisir ces quatre-là parce qu'ils encodent des règles, et non parce qu'ils sont gros.
- **Correction appliquée** : 27 tests sur quatre composants. `order-list` (4) — l'assertion décisive n'est pas « la dernière requête porte `page=1` », qui passait déjà avant la correction de D-05, mais « aucune requête ne porte à la fois l'ancienne page et le nouveau filtre ». `payment-panel` (5) — « Paiement confirmé » ne s'affiche que pour une commande payée, les boutons de simulation seulement pour le prestataire de simulation, et l'avertissement précède le bouton **dans le DOM** : un ordre d'affichage est une décision d'interface, donc vérifiable. `cart-client` (10) — le panier n'est jamais annoncé vide avant la lecture de `localStorage` (défaut réellement constaté en navigateur), et un échec de commande ne vide pas le panier. `profile-manager` (8) — une saisie invalide bloque l'envoi et l'API n'est jamais appelée.
- **Substitution assumée** : `profile-manager` remplace `work-editor`, pour deux raisons mesurées. Son schéma est déclaré **en ligne**, donc couvert par rien, alors que celui de `work-editor` l'est déjà par `work-editor.schema.test.ts` — le test y aurait doublé une couverture existante. Et `work-editor` embarque TipTap, le chargement de données, le rognage de couverture et le fournisseur de tenant : le coût de son simulacre dépasse la valeur du test, et un test porté par une pile de doubles vérifie surtout les doubles. Ce que ces tests garantissent et qu'aucun test de schéma ne peut garantir : que le résolveur est bien **câblé** au formulaire — un schéma juste mais non branché laisse passer n'importe quelle saisie.
- **Chaque test a été vérifié dans les deux sens.** Quatre régressions injectées volontairement — la remise à la page 1 retirée, le retour d'hydratation du panier court-circuité, le résolveur zod débranché, « payée » élargi à « échouée » — font échouer exactement les tests prévus. L'assertion d'ordre dans le DOM échoue si on l'inverse. Un test qu'on n'a jamais vu échouer ne prouve rien.

### D-09 — P2 — ✅ **RÉSOLU** (`c797f06`) — `next build` échoue de façon reproductible sur ce poste Windows

- **Où** : `frontend/` — `pnpm run build`, deux exécutions consécutives, même échec. `FATAL: An unexpected Turbopack error occurred` → `[project]/app/globals.css [app-client] (css)` → `evaluate_webpack_loader` → `creating new process` → `node process exited before we could connect to it with exit code: 0`.
- **Diagnostic** : **ce n'est pas un défaut du code.** Turbopack panique en lançant le sous-processus Node qui exécute le chargeur PostCSS ; l'échec est dans l'outil, pas dans la feuille de style. Je l'ai confirmé par élimination : `docker build ./frontend` — qui exécute le même `next build` sous Linux — **réussit**, et `tsc --noEmit`, `eslint` et les 65 tests passent. J'ai aussi vérifié la piste la plus évidente, l'import `@import "shadcn/tailwind.css"` de `globals.css:3` : il résout correctement (`shadcn@4.17.0` exporte bien `./tailwind.css`, le fichier existe — il était seulement masqué par le lien symbolique pnpm).
- **Conséquence** : pas de risque de production, puisque le chemin de déploiement réel est l'image Docker et qu'elle se construit. Mais `pnpm build` ne peut pas servir de garde locale sur ce poste, et le symptôme — une panique illisible pointant un fichier CSS sain — fera perdre des heures à qui le rencontrera sans cette note.
- **Correction** : ne rien changer au code. Consigner le contournement dans `README.md` (section Tests/Qualité) : vérifier le build par `docker build ./frontend`, la CI s'en charge par ailleurs. Si le build local est jugé nécessaire, les pistes utiles sont dans cet ordre — vider `.next/`, essayer `next build --webpack` pour contourner Turbopack, vérifier un verrou d'antivirus sur le dossier (le dépôt note déjà des `ERR_PNPM_EPERM` intermittents sous Windows, même famille de cause).
- **Correction appliquée** : aucun changement de code, conformément au diagnostic. Le README porte la section « Si `pnpm build` du frontend échoue sous Windows », avec la trace exacte, l'affirmation explicite que ce n'est pas une régression, la vérification par `docker build ./frontend` et les trois pistes dans l'ordre utile. La CI construit les deux images à chaque poussée : une vraie régression de build y apparaîtra, ce qui rend le build local non critique.

### D-10 — P3 — ✅ **RÉSOLU** (5 points sur 5) — Points mineurs, groupés

| # | Où | Constat | Correction |
|---|---|---|---|
| a | `config/environment.ts:445-494` | Cinq blocs `if (NODE_ENV === production && X === DÉFAUT_DEV)` quasi identiques, alors que le motif « extraire un validateur » existe déjà (`validators/feexpay-env.validator.ts`) et n'a pas été appliqué ici. | Table `[clé, valeurDév, conséquence]` parcourue en boucle, ou `validators/production-secrets.validator.ts`. Gain : ajouter un secret devient une ligne. |
| b | `lib/server/bff-proxy.ts:80-88` | La liste blanche d'en-têtes de réponse ne laisse passer que `content-type` par défaut ; `set-cookie` et les en-têtes de cache sont silencieusement jetés. | Sans effet aujourd'hui (l'authentification passe par les Server Actions). Documenter la limite dans le JSDoc : c'est un piège pour la première route proxifiée qui aura besoin d'y poser un cookie. |
| c | `vitest.config.mts` | `jsdom` recréé 13 fois, **76 % des 24,5 s** de la suite — Vitest le signale lui-même. | `pool: 'vmThreads'` (conserve l'isolation par fichier). |
| d | `.gitattributes` | Ne fige `eol=lf` que pour `*.sh`, `Dockerfile`, `*.yml`. Avec `core.autocrlf=true`, git avertit sur ~90 fichiers TS/TSX. Bénin (le dépôt reste en LF, vérifié : `pagination.tsx` → 1 ligne modifiée, pas de réécriture complète), mais bruyant et dépendant de la configuration locale de chacun. | Ajouter `* text=auto eol=lf` pour rendre le comportement indépendant du poste. |
| e | `drivers/feexpay-payment.driver.ts:179`, `drivers/openpay-payment.driver.ts:161`, `admin/settings/tenant-dashboard.tsx:71` | Suppressions ESLint nues, sans motif — alors que toutes les autres du dépôt en portent un (bonne pratique tenue partout ailleurs). | Ajouter le motif après `--`, ou retirer la suppression. |

**Corrections appliquées** (`3e790bf`, `15e0505`, `4756f3c`, `3f3e861`, `e4847ef`) :

- **(a)** `validators/production-secrets.validator.ts` existe. **Rectification au constat** : j'avais écrit « cinq blocs quasi identiques ». Ils sont **quatre** identiques ; le cinquième, `APP_DEBUG`, ne compare pas une valeur de développement mais refuse un mode, et reste donc en place. Le validateur ne se contente pas de dédupliquer : il **héberge aussi les quatre valeurs par défaut de développement**, qui étaient déclarées cinquante lignes plus haut sans rien les relier à leur interdiction. C'était le vrai défaut — on pouvait ajouter une valeur de développement sans son garde-fou, précisément l'oubli que ce contrôle existe pour empêcher. `environment.ts` importe les constantes et appelle le validateur : un seul sens de dépendance, sans cycle. Les messages de refus sont inchangés au caractère près, ce que confirment sans modification les 26 tests de `environment.spec.ts` qui les vérifient.
- **(b)** La limite de la liste blanche est documentée dans le JSDoc de `ProxyToApiOptions.responseHeaders`, en nommant l'échec qu'elle produira : bon statut, pas de session.
- **(c)** `pool: 'vmThreads'`. **Mesure** : 24,5 s → 11,91 s, puis 7,41 s après les corrections de D-05, à nombre de tests constant (65).
- **(d)** `* text=auto eol=lf` ajouté. Vérifié qu'aucun fichier n'est réécrit en entier.
- **(e)** Traité par la cause plutôt que par le symptôme : plutôt que d'ajouter un motif à chaque suppression, la règle `no-unused-vars` accepte désormais le préfixe `_`, convention que le code suivait déjà. **Rectification** : il y avait **cinq** suppressions de ce type dans les pilotes, pas deux — trois portaient un motif, ce qui les rendait moins visibles au recensement. Les cinq disparaissent. La justification qui n'existait qu'en commentaire de suppression est conservée : en tête de la règle pour la convention, et sur `parseWebhook` de `feexpay-payout`, seul endroit où elle n'était pas redite plus haut dans le fichier. `tenant-dashboard.tsx` relevait d'un cas distinct — une règle de hooks React, non un paramètre inutilisé : `router` est déclaré dans les dépendances au lieu d'éteindre `react-hooks/exhaustive-deps`. L'objet est stable d'un rendu à l'autre dans l'App Router, donc le comportement est identique ; une dépendance omise se remarque, une règle éteinte non.

### D-11 — P1 — ✅ **RÉSOLU** (`6a541ba`) — Le conteneur de migration gardait un privilège dont il n'avait plus l'usage

- **Où** : `docker-compose.yml:146` — `DATABASE_URL="$ADMIN_DATABASE_URL" pnpm run db:seed`.
- **Problème** : le seed s'exécute sous le rôle d'administration, celui qui traverse RLS. La justification commentée était valable : il écrivait dans `tenants`, `authors` et `works`, toutes sous `FORCE ROW LEVEL SECURITY`, et la policy `tenants_insert` rejetait l'écriture sous le rôle applicatif. Mais depuis `41b7489`, le seed n'écrit plus que dans `roles`, `categories`, `payment_providers`, `settings`, `commission_rules` et `distribution_terms` — **vérifié : aucune de ces six tables n'est sous RLS** (`grep` sur les 30 tables protégées des migrations). L'élévation est un privilège résiduel.
- **Pourquoi c'est un problème** : c'est une entorse au moindre privilège sur le chemin de déploiement, et surtout un privilège dont la raison d'être a disparu sans que personne ne s'en aperçoive — le commentaire qui le justifiait décrivait un état du code supprimé trois mois plus tôt. C'est ainsi qu'un privilège temporaire devient permanent.
- **Conséquence** : limitée aujourd'hui (le conteneur est éphémère et son identifiant n'est jamais transmis à l'API), mais la surface est réelle : un seed compromis ou une future ligne de seed mal placée écrirait dans n'importe quelle table de n'importe quel tenant sans qu'aucune policy ne s'y oppose.
- **Correction** : faire tourner `db:seed` sous `DATABASE_URL` comme les migrations.
- **✅ Vérification faite, en marge de D-12** : la reproduction du job de CI a exécuté `prisma migrate deploy` **puis** `prisma db seed` sous le seul rôle `gebook_user` (`NOSUPERUSER`, `NOBYPASSRLS`, créé par le vrai `01-app-role.sh`), sur une base neuve, suivis des 18 suites e2e : **tout passe**. Le privilège d'administration est donc démontré inutile, et c'est déjà ainsi que la CI procède. Reste à appliquer dans `docker-compose.yml` : une seule ligne, mais elle touche le chemin de migration en production et mérite votre décision.

### D-12 — P1 — ✅ **RÉSOLU** (`49c32f8`) — Un pipeline de CI complet que rien n'exécutait

- **Où** : `.gitlab-ci.yml` (6 559 octets, 11 jobs) ; absence de `.github/workflows/`.
- **Problème** : le dépôt n'a qu'un seul remote, `origin` → `github.com`. GitHub n'exécute pas `.gitlab-ci.yml`, et il n'existe aucun workflow GitHub Actions. **Les onze jobs — lint, `lint:arch`, typecheck, build, tests unitaires, migrations, seed, e2e, `pnpm audit --prod` bloquant, construction des deux images, deux analyses Trivy — n'ont jamais tourné et ne tourneront pas.**
- **Pourquoi c'est un problème** : ce rapport comptait la CI parmi les points conformes, et D-01 recommandait de « pousser la branche et laisser le pipeline se prononcer ». Les deux étaient faux. Plus grave que l'absence de CI : la **croyance** en une CI. Un garde-fou que l'on croit en place est un garde-fou que l'on cesse de remplacer par de la vigilance — et toutes les vérifications de cet audit ont dû être exécutées à la main, sur un seul poste Windows, pour cette raison.
- **Conséquence** : aucune vérification automatique ne s'oppose à une régression. Les seuls filets réels sont le hook pré-commit (lint et formatage des fichiers indexés, sans les tests) et la discipline du développeur.
- **Correction appliquée** : `.github/workflows/ci.yml`, quatre jobs dont deux en matrice — `backend-verify`, `frontend-verify`, `audit` (× backend/frontend), `image` (× backend/frontend, build + Trivy). Validé par `actionlint` : aucun constat.
- **Le portage n'a pas été une recopie, et c'était justifié** : un pipeline jamais exécuté peut contenir des erreurs qu'on porterait telles quelles. Deux hypothèses d'échec ont été testées avant d'écrire, et **les deux se sont révélées fausses** — ce qui valait mieux que de les contourner par précaution :
  - `pnpm build` du frontend sans aucune variable `NEXT_PUBLIC_*` : `apiBaseUrl()` (`lib/server/api.ts:56-63`) lève si `NEXT_PUBLIC_API_URL` est absente, et le Dockerfile lui donne une valeur par défaut. Image construite avec `--build-arg NEXT_PUBLIC_API_URL=` : **succès**. Aucune page ne prérend à travers cette fonction. Le job ne fournit donc rien — en fournir laisserait croire que c'est requis à la construction.
  - la suite e2e sans `backend/.env`, que `ConfigModule` charge localement (`app.module.ts:31`) et qui n'existe pas en CI : craint en échec faute de `PAYMENT_WEBHOOK_SECRET`, `SETUP_TOKEN`, `CREDENTIALS_ENCRYPTION_KEY`. Reproduite à l'identique sur une base jetable montée avec le vrai `01-app-role.sh`, `.env` écarté, avec les trois seules variables du pipeline : **18 suites, 267 tests, tous verts**. `test/support/test-env.ts` et les valeurs par défaut suffisent.
- **Écarts assumés par rapport au fichier GitLab** : `container: node:24-bookworm` plutôt que `setup-node` (garde le service PostgreSQL joignable sous son nom, donc des URL identiques) ; contrôle de santé sur le service PostgreSQL, que GitHub exige là où GitLab s'en passait ; construction et analyse Trivy réunies par image, pour éviter de faire voyager un `docker save` de plusieurs centaines de mégaoctets entre deux jobs ; déclenchement aussi sur `develop`, branche d'intégration réelle, et `workflow_dispatch` ; `permissions: contents: read`.
- `.gitlab-ci.yml` est conservé avec une en-tête qui dit qu'il n'est pas exécuté. `README.md` et `CONTRIBUTING.md`, qui désignaient la CI par ce fichier, sont corrigés.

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
└── seed.ts                      INCHANGÉ en structure (voir la rectification de D-02 : la
                                 scission en reference/config/demo proposée ici n'avait plus
                                 d'objet, les données de démonstration ayant déjà été
                                 supprimées par 41b7489). Un seul fichier, gouverné par une
                                 règle explicite : il crée les lignes de référence, et ne met
                                 à jour que les colonnes qu'aucun administrateur ne possède.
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
| CI/CD — contenu du pipeline | **CONFORME** | lint, lint:arch, typecheck, build, unit, migrate, seed, e2e, `pnpm audit --prod` bloquant, build des images, Trivy |
| CI/CD — exécution du pipeline | **CONFORME** (D-12 corrigé) | `.github/workflows/ci.yml` : quatre jobs (dont deux en matrice) sur PR, poussées vers `main`/`develop`, tags et déclenchement manuel. Validé par `actionlint`, et ses deux jobs les plus risqués reproduits localement avant écriture |
| **Initialisation de la base** | **CONFORME** (D-02 corrigé) | `RUN_SEED=true` est désormais correct en production : le seed pose les données de référence, laisse `fake` inactif, ne désigne aucun prestataire par défaut et ne réécrit aucune colonne administrable. Vérifié sur une base jetable |
| **Ce qui est déployé** | **CONFORME** (D-01 corrigé) | les 428 fichiers sont commités en 7 lots et poussés sur `origin/develop` (`2d26ebe..0ef7a62`). Le dépôt livre désormais l'architecture décrite par sa documentation |
| Déploiement automatisé | **À AMÉLIORER** | assumé : déploiement manuel via Dokploy (prod) ou Compose (staging), documenté. Acceptable à ce stade ; les images étant déjà construites et scannées en CI, la publication vers un registre est un petit pas |
| Vérification locale du build frontend | **À AMÉLIORER** | **D-09** : impossible sur ce poste Windows ; sans effet sur la production (Docker/Linux réussit) |

**Les trois blocages — D-01, D-02 et D-12 — sont corrigés.** Il ne reste, sur cet axe, que **D-11** : une ligne de `docker-compose.yml` qui accorde au conteneur de migration un privilège dont la vérification de D-12 a démontré l'inutilité. Tout le reste de la chaîne de déploiement est au niveau professionnel attendu.

---

## H. Plan d'amélioration priorisé

Les efforts sont des ordres de grandeur (±50 %) en jours-ingénieur pour quelqu'un qui connaît la base de code. Risque de régression : **F**aible · **M**oyen · **É**levé.

> **Ce plan est conservé dans son état d'origine**, y compris ses estimations, pour qu'on puisse les confronter au travail réellement fait. L'état de chaque ligne se lit en §D et le détail en §J. Les douze lignes sont traitées ; le seul écart au plan est l'ordre de D-05 et D-08, argumenté en §J.7.

### P0 — à faire avant toute autre chose

| # | Action | Effort | Risque |
|---|---|---|---|
| ~~**D-01**~~ | ✅ **Fait** — 428 fichiers en 7 lots, poussés (`2d26ebe..0ef7a62`). Les 6 lots prévus sont devenus 7 : la réécriture d'alias touchant 113 des 130 fichiers backend modifiés, « alias » et « scission des services » n'étaient pas séparables sans produire des commits qui ne compilent pas. Le 7ᵉ lot corrige le hook pré-commit, incapable de traiter un gros lot sous Windows. | — | — |
| ~~**D-02**~~ | ✅ **Fait** (`9f02677`) — mais **pas comme prévu** : voir la rectification en D-02. Ni scission du seed (plus d'objet), ni modification de `PaymentsModule` (inutile). À la place, une règle d'appartenance des colonnes, qui corrige en outre une perte de configuration de production que ce rapport n'avait pas vue. Vérifié sur base jetable. | 0,3 j | F (aucune colonne de moins écrite ; 298 tests verts) |
| **D-11** | Réduire le privilège du conteneur `migrator` à `DATABASE_URL`. **Vérification déjà faite** en marge de D-12 : migrations, seed et 18 suites e2e passent sous le seul rôle applicatif. Reste une ligne à changer, et votre accord. | 0,1 j | F (le comportement est mesuré, plus supposé) |
| ~~**D-12**~~ | ✅ **Fait** (`49c32f8`) — `.github/workflows/ci.yml`. Les deux hypothèses d'échec du pipeline jamais exécuté ont été testées avant écriture, et réfutées toutes les deux. | 0,4 j | F |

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
| **Séparation des responsabilités** | **CONFORME** *(était À AMÉLIORER)* | Très bonne au backend — contrôleurs minces, services scindés par préoccupation, DTO par module. La réserve sur `tenant-context.ts` est levée (D-03 : la primitive est dans `common/tenancy/`, et la règle est exécutable et bloquante). La convention du frontend est tenue partout où elle apporte quelque chose (D-05), avec une exception argumentée et non une omission : `activity-log-manager`, une requête et aucun formulaire. |
| **Maintenabilité** | **CONFORME** *(était À AMÉLIORER)* | Les signaux objectifs sont excellents (0 `any`, 0 `TODO`, 0 cycle de fichiers, 410 tests verts, commentaires qui justifient). Les deux réserves sont levées : les alias sont déclarés une seule fois et documentés avec leur règle d'usage (D-06), et la règle ESLint désactivée par copie l'est redevenue par la correction de la cause — les états contradictoires ont disparu, pas seulement les suppressions (D-05). |
| **Facilité de reprise** | **CONFORME** | `ARCHITECTURE.md` (§8 « où ajouter une fonctionnalité », §9 « ce qu'on ne fait pas »), `CONTRIBUTING.md`, 5 ADR et un index `docs/` : c'est beaucoup mieux que la moyenne. L'obstacle majeur est levé — un clone donne désormais l'architecture décrite (D-01 corrigé). Reste la finition documentaire de D-07, sans gravité pour une reprise. |
| **Préparation au déploiement** | **CONFORME** | Images construites et vérifiées, non root, healthchecks, migrations en conteneur dédié, Expand/Contract, sauvegardes, RLS. Les trois blocages sont levés : l'amorçage est correct en production et rejouable sans perte (D-02), le dépôt livre l'architecture auditée (D-01), et un pipeline **réellement exécuté** vérifie désormais lint, archi, types, build, 298 tests unitaires, 267 tests e2e, l'audit des dépendances et les deux images (D-12). D-11 est levé : le conteneur de migration n'a plus le privilège dont il n'avait plus l'usage, et le cycle complet a été rejoué sous le seul rôle applicatif. |
| **Fondations de test** | **CONFORME** *(était À AMÉLIORER)* | 298 tests unitaires et 18 suites e2e (267 tests) avec une frontière d'environnement exemplaire, plus 112 tests frontend. La couche manquante est en place : l'état d'interface est désormais couvert là où ce frontend échouera réellement — pagination remise à zéro, hydratation du panier, panier non vidé sur échec, saisie invalide qui bloque l'envoi (D-08). Et chacun de ces tests a été vu échouer sur une régression injectée. |
| **Sécurité de conception** | **CONFORME** | Validation stricte des entrées (`whitelist` + `forbidNonWhitelisted`), cookie `httpOnly` jamais exposé au JavaScript navigateur, CORS en liste explicite, corps brut conservé pour les signatures de webhook, chemins du relais BFF encodés, rôle base de données sans `BYPASSRLS`, secrets de développement refusés en production, `pnpm audit --prod` et Trivy bloquants en CI. |

### Appréciation d'ensemble

GeBook est un projet **bien conçu, construit avec méthode, et dont les fondations techniques n'ont pas besoin d'être refaites**. Le second lot de refonte a réglé la plupart des constats structurels de novembre — scission des services, alias, regroupement de `src/lib/`, barrière architecturale backend, hooks et schémas colocalisés — et l'a fait proprement : tout est vert, mesuré, et les deux images se construisent.

Le paradoxe de cet audit est que **le risque principal n'est pas dans le code mais dans son statut** : la meilleure version de cette architecture n'était ni commitée, ni validée, ni descriptible. C'est maintenant fait — 428 fichiers en 7 lots, poussés.

La correction a cependant déplacé le diagnostic sur deux points, et il faut le dire franchement. **Le défaut du seed n'était pas celui que ce rapport décrivait.** Je l'avais lu comme un mélange de natures de données à scinder en trois fichiers ; c'était en réalité un conflit de propriété de colonnes entre le seed et le back-office, qui faisait perdre la configuration de production à **chaque** déploiement — un défaut plus grave, et dont la correction ne demandait aucun fichier nouveau. La leçon tient à la mission elle-même : les commentaires et les documents décrivaient un seed supprimé trois mois plus tôt, et c'est en lisant le fichier au moment de le corriger, et non en lisant ce qui l'entoure, que le vrai défaut est apparu.

**Et la vérification que ce rapport invoquait comme garantie n'existait pas** : le pipeline était écrit pour GitLab, le dépôt est sur GitHub, rien ne l'exécutait (D-12). Compter la CI parmi les points conformes était une erreur de cet audit. Elle est corrigée, et le portage a valu mieux qu'une recopie : les deux hypothèses d'échec d'un pipeline jamais exécuté ont été testées avant d'être portées, et toutes deux réfutées — dont celle qui aurait fait échouer la suite e2e faute de `.env`, désormais exécutée pour la première fois (267 tests verts).

Le reste — un fichier de 39 lignes à déplacer, un outil à dupliquer côté frontend, une convention à finir d'appliquer, une table d'alias à documenter, un privilège à réduire — relevait de la finition, et c'est fait.

**Ce que la phase de correction a réellement changé, au-delà de la liste des constats.** Trois règles de ce projet n'existaient qu'en prose et sont désormais exécutables et bloquantes : un module ne forme pas de cycle avec un autre, l'isomorphe ne dépend de rien d'orienté, un composant client ne lit pas `lib/server/`. Deux d'entre elles ont demandé une cinquantaine de lignes possédées, parce qu'aucun outil du marché ne sait les exprimer — l'une dépend du contenu d'un fichier, l'autre d'une granularité que `dependency-cruiser` n'évalue pas. Et un pipeline les exécute enfin.

Mais la leçon la plus utile de cette phase ne concerne pas l'outillage. **Six de mes douze diagnostics se sont révélés inexacts, et aucun ne l'a été par relecture** : chacun est tombé en essayant de corriger, sur un conteneur jetable, sur une suite exécutée pour la première fois, sur un contrôle neuf qui a d'abord signalé vingt-et-une violations imaginaires. Un audit qui n'exécute rien produit des constats vraisemblables ; c'est la correction qui les départage. Les six rectifications figurent **à côté** du texte d'origine, jamais à sa place — un rapport qui se réécrit après coup ne vaut plus rien comme trace, et c'est sa valeur de trace qui le rendra utile dans six mois.

---

## J. Journal des corrections

Phase ouverte le 2026-12-08 après validation. Chaque entrée dit ce qui était prévu, ce
qui a réellement été fait, et où les deux divergent.

### J.1 — D-01 : commiter et pousser la refonte

**Prévu** : 345 fichiers en 6 lots thématiques. **Fait** : 428 fichiers en 7 lots,
poussés sur `origin/develop` (`2d26ebe..0ef7a62`), `+12 598 / −100 419`.

| Commit | Objet | Fichiers |
|---|---|---|
| `deee1c5` | `chore(depot)` — Node 24, désindexation de `graphify-out/` | 9 |
| `8565006` | `docs` — ARCHITECTURE, CONTRIBUTING, 5 ADR, index, `history/` | 13 |
| `c56b451` | `docs(reports)` — les quatre audits | 7 |
| `29f4522` | `ci(build)` — Node 24 dans les images, `lint:arch`, Trivy | 4 |
| `3d3f77e` | `fix(hooks)` — découpage des listes passées à lint-staged | 1 |
| `7ebf857` | `refactor(backend)` — alias, scissions, frontières figées | 177 |
| `0ef7a62` | `refactor(frontend)` — `src/lib` par frontière, back-office regroupé | 217 |

**Deux écarts.** (a) Les six lots prévus séparaient « alias de chemins » et « scission
des services » : impossible proprement, la réécriture d'alias touchant 113 des 130
fichiers backend modifiés, et `payments.service.ts` mêlant les deux dans les mêmes
hunks. Les séparer aurait exigé un découpage à l'intérieur des fichiers, pour des
commits intermédiaires qui ne compilent pas ; le découpage suit donc les coutures
réelles du diff. (b) Le 7ᵉ lot n'était pas prévu : le hook pré-commit échouait sur
« La ligne de commande est trop longue » (169 chemins backend = 7 453 caractères, limite
`cmd.exe` ≈ 8 191), ce qui rendait la refonte **non commitable** sans désactiver le
filet — une raison concrète de plus à sa stagnation dans le répertoire de travail.
Corrigé par un découpage en paquets de 40.

**Vérifié après commit** (nécessaire : le hook a appliqué `prettier --write` à 343
fichiers, les octets commités diffèrent donc des octets audités) — backend `tsc` 0,
`pnpm lint` 0, dependency-cruiser 0 violation sur 234 modules, 298 tests / 32 suites ;
frontend `tsc` 0, ESLint 0, 65 tests / 13 fichiers.

### J.2 — D-02 : l'amorçage de la production

**Prévu** : scinder `seed.ts` en `reference` / `config` / `demo`, et conditionner
l'injection des pilotes `fake` dans `PaymentsModule`. **Fait** : ni l'un ni l'autre.

Les deux étaient inadaptés, et le dire importe plus que l'avoir proposé :
- les données de démonstration avaient déjà été supprimées par `41b7489` — la scission
  n'avait plus d'objet, et la faire aurait été un découpage sans justification ;
- `resolveProvider()` exigeant déjà `status === active`, une ligne inactive en base
  suffit à fermer la route ; la fabrique conditionnelle était du code en trop.

Le défaut réel, trouvé en lisant le fichier plutôt que ce qui l'entoure : le seed et le
back-office se disputaient les mêmes colonnes, et le seed étant rejoué à chaque `up`,
chaque déploiement annulait la configuration du Superadmin. **Correction** : une règle
d'appartenance des colonnes (`9f02677`), `fake` semé inactif en production, et
`default_payment_provider` pas semé du tout.

**Vérifié sur une base PostgreSQL 17 jetable**, montée puis détruite : migrations
appliquées, seed de développement, configuration d'administrateur posée, seed rejoué en
`NODE_ENV=production`. L'ancien seed détruisait les quatre valeurs, le nouveau les
laisse intactes (tableau en D-02). Installation de production neuve : `fake` inactif,
aucun prestataire par défaut, 3 rôles / 5 catégories / 4 jeux de conditions présents,
idempotent au second passage. Puis backend `tsc` 0, `pnpm lint` 0, dependency-cruiser
0 violation, 298 tests / 32 suites.

### J.3 — Constats nés de la correction

- **D-11** — le conteneur `migrator` élève le seed au rôle traversant RLS alors
  qu'aucune des six tables qu'il écrit encore n'est sous RLS. Signalé, **non appliqué** :
  cela modifie le chemin de migration en production.
- **D-12** — `.gitlab-ci.yml` n'est exécuté par personne : le seul remote est GitHub et
  il n'existe aucun workflow Actions. Ce rapport comptait la CI parmi les points
  conformes ; c'était faux.
- **Nit** — `pnpm lint` ne couvre que `{src,test,prisma}/**/*.ts`. Un `eslint .` échoue
  sur 3 fichiers `.cjs` absents du projet TypeScript (`scripts/register-dist-paths.cjs`
  entre autres). Préexistant, sans gravité, à ranger avec D-10.

### J.4 — D-12 : porter le pipeline vers la forge qui l'exécute

**Prévu** : porter `.gitlab-ci.yml` vers GitHub Actions. **Fait** : `49c32f8`,
`.github/workflows/ci.yml`, quatre jobs dont deux en matrice.

Un pipeline jamais exécuté peut contenir des erreurs, et les porter à l'aveugle
les aurait portées aussi. Deux hypothèses d'échec testées avant écriture, **toutes
deux réfutées** :

| Hypothèse | Test | Résultat |
|---|---|---|
| `next build` échoue sans `NEXT_PUBLIC_API_URL` (`apiBaseUrl()` lève) | image frontend construite avec `--build-arg NEXT_PUBLIC_API_URL=` | **succès** — aucune page ne prérend à travers cette fonction |
| la suite e2e échoue sans `backend/.env`, absent en CI | job reproduit à l'identique sur base jetable, `.env` écarté, 3 variables | **18 suites / 267 tests verts** |

Le second test a produit deux acquis en passant : la suite e2e est **exécutée pour
la première fois**, et `migrate deploy` + `db:seed` ont tourné sous le seul rôle
`gebook_user` — ce qui démontre D-11 au lieu de le supposer.

Écarts assumés : `container:` plutôt que `setup-node` (service PostgreSQL joignable
par son nom), contrôle de santé sur le service (GitHub l'exige, GitLab s'en
passait), build et Trivy réunis par image (évite un `docker save` de plusieurs
centaines de Mo entre deux jobs), déclenchement aussi sur `develop`,
`permissions: contents: read`. Validé par `actionlint` : aucun constat.

### J.5 — D-11 puis D-03

**D-11** (`6a541ba`) — le conteneur `migrator` élevait le seed à `ADMIN_DATABASE_URL`.
La vérification étant déjà faite en §J.4, il ne restait qu'à l'appliquer : commande du
migrateur dans les deux fichiers Compose, variable supprimée (elle était aussi déclarée
sans être utilisée dans les deux fichiers de CI), et commentaires remis en accord avec
le code là où ils décrivaient encore un catalogue de démonstration disparu.

Un incident à consigner, détecté avant commit : mon script d'édition a d'abord écrasé le
`$$RUN_SEED` des deux commandes Compose en `$RUN_SEED` — `String.replace` interprète
`$$` comme un `$` littéral dans le texte de remplacement. Compose aurait alors
interpolé la variable au rendu au lieu de la laisser au shell du conteneur, et la
condition `RUN_SEED` aurait été inopérante. Réparé, puis les deux fichiers vérifiés par
`docker compose config` : la commande rendue est exacte.

**D-03** (`c75b99b`) — voir la rectification du constat : **ce rapport s'était trompé sur
les deux cycles, dans le sens inverse de ce qu'il annonçait**, et la règle qu'il
proposait n'était pas exprimable comme décrite. Les deux erreurs n'ont été visibles
qu'en mesurant.

| Mesure | Avant | Après |
|---|---|---|
| Cycles entre dossiers de module | 2 | 1, toléré et documenté |
| Cycles entre fichiers | 0 | 0 |
| Importeurs de `tenant-context` | 21 fichiers, 6 modules | identiques, via `@common/tenancy` |

Vérifié après commit (le hook a reformaté les 21 fichiers) : `tsc` 0, `pnpm lint` 0,
`lint:arch` 0, 298 tests / 32 suites.

### J.6 — D-04 à D-10

Trois enseignements de ce lot, au-delà du détail consigné dans chaque constat.

**a. Une règle peut être juste et inexprimable.** La barrière la plus importante du
frontend — un composant client ne lit pas `lib/server/` — ne s'écrit ni en
`dependency-cruiser` ni en ESLint, parce qu'elle dépend de la directive `"use client"`,
donc du contenu d'un fichier et non de son graphe d'imports. Même constat que pour les
cycles entre dossiers de module côté backend (§J.5) : l'outil lit le JSON de
`dependency-cruiser`, et le contrôle qui manque tient en une cinquantaine de lignes
possédées. Dans les deux cas, l'alternative était d'accepter une règle écrite en prose
que personne n'exécute.

**b. Le premier état d'un contrôle neuf est le faux positif.** Le contrôle de frontière
client/serveur a signalé 21 violations, toutes fausses, toutes par `lib/actions/` — un
composant client qui importe une Server Action est du Next.js correct. Un contrôle qui
n'a jamais été vu échouer *à tort* n'a pas été compris. Chaque nouveau contrôle de ce
lot a donc été vérifié dans les deux sens : passant sur l'arbre réel, échouant sur une
violation injectée volontairement.

**c. Trois des corrections ont rectifié mon propre constat.** D-04 (règle annoncée comme
une ligne de configuration, en réalité inexprimable), D-10a (quatre blocs identiques et
non cinq, et le défaut réel n'était pas la duplication mais le lien absent entre une
valeur de développement et son interdiction en production), D-10e (cinq suppressions et
non deux ; trois portaient un motif, ce qui les avait rendues invisibles au
recensement). Avec D-02, D-03 et D-12, cela porte à six les diagnostics corrigés par la
mesure. Chacun est rectifié **à côté** du texte d'origine, jamais à sa place.

**Le périmètre de `pnpm lint` n'était pas un défaut.** J'avais noté (§J.3) que `eslint`
échouait sur trois fichiers `.cjs` hors projet TypeScript. Mesure : le script du projet
est `eslint "{src,test,prisma}/**/*.ts"`, et il passe. L'échec venait de mon propre
`eslint .`. Les fichiers de configuration CommonJS sont hors périmètre à dessein. Rien
à corriger — point retiré.

### J.7 — D-08 puis D-05, dans cet ordre

**Le seul point où j'ai changé l'ordre du plan, et non son contenu.** D-08 était
classé P2 et la seconde moitié de D-05 en P1. Je les ai inversés : refactoriser
2 700 lignes de composants sans un seul test de rendu, c'est réécrire à l'aveugle
et appeler ça une amélioration. Les 27 tests d'abord, l'extraction ensuite.

**Le filet a servi, et c'est mesurable.** Après refactorisation de `order-list` et
`profile-manager`, leurs 12 tests passent sans une modification. Ce n'est pas une
preuve que le refactor est bon ; c'est la preuve qu'il n'a rien cassé de ce que ces
écrans promettent — et c'est précisément ce qu'on ne peut pas savoir autrement.

**Deux décisions de ne pas faire**, qui comptent autant que le reste :

- `work-editor` n'a pas été testé, `profile-manager` l'a été à sa place. Le schéma de
  `work-editor` est déjà couvert, et le composant embarque TipTap, du chargement de
  données et le rognage de couverture : un test porté par une pile de doubles vérifie
  surtout les doubles. Celui de `profile-manager` est déclaré en ligne, donc couvert
  par rien.
- `activity-log-manager` n'a pas reçu le motif. Une requête, aucun formulaire, une
  règle locale déjà explicite. Le motif est une convention utile, pas un quota de
  fichiers à atteindre ; l'appliquer là aurait été le multiplier, pas l'étendre.

**Ce que la phase de correction a coûté et rendu.** Côté frontend, la suite passe de
65 à 112 tests et de 24,5 s à son état actuel ; 467 lignes ont quitté sept composants
pour des fichiers testables. Côté backend, 298 tests unitaires et, pour la première
fois dans l'histoire du dépôt, 267 tests e2e réellement exécutés. Quatre barrières
exécutables là où il n'y avait que de la prose : les cycles entre dossiers de module,
les quatre règles de couches du frontend, la frontière client/serveur, et une CI qui
exécute enfin tout cela.

**Reste ouvert, sans priorité assignée** : sortir `admin-activity-log.{controller,module}` dans
leur propre dossier de module lèverait la dernière paire tolérée par
`check-module-cycles`. Deux fichiers déplacés, aucune abstraction ajoutée — mais cela
fragmente un domaine, d'où la décision laissée ouverte.

---

## Annexe — Ce que cet audit n'a pas couvert

> **Mise à jour du 2026-12-08 (phase de correction).** Un point de cette annexe
> est levé : la suite e2e, lue mais non exécutée au moment de l'audit, **a été
> exécutée** pendant la correction de D-12 — 18 suites, 267 tests, tous verts,
> sur une base PostgreSQL 17 jetable créée puis détruite. Le reste de l'annexe
> tient toujours.

- **L'exactitude des flux financiers** (paiements, commandes, commissions, retraits) : traitée par [`software-engineering-audit.md`](software-engineering-audit.md) et [`critical-flows-analysis.md`](critical-flows-analysis.md) du 2026-10-16. **Les corrections U1–U5, U7 et D1–D9 de [`remediation-roadmap.md`](remediation-roadmap.md) restent ouvertes** — j'ai vérifié U6 (paiement factice en production) parce qu'il croise la préparation au déploiement, et il est toujours ouvert. Les autres n'ont pas été re-vérifiés et ne doivent pas être considérés comme réglés.
- **La suite e2e** n'a pas été exécutée dans le cadre de cet audit (elle écrit en base ; les 18 suites et leur frontière d'environnement ont été lues, pas jouées). Les 298 tests unitaires et les 65 tests frontend, eux, ont été exécutés.
  - **Levé depuis** : la correction de D-12 puis de D-06 l'a exécutée, sur conteneur PostgreSQL jetable — 267 tests verts, deux fois. C'était sa **première exécution dans l'histoire du dépôt**, et elle a servi à réfuter deux hypothèses d'échec que je tenais pour probables. Un contrôle qu'on remanie sans l'avoir vu passer une fois n'est pas vérifié.
- **Les performances** sous charge, et le comportement réel des prestataires de paiement en sandbox.
- **L'accessibilité** et la revue d'interface du frontend.
- **Le graphe de connaissance** `graphify-out/` date du 2026-08-25 : périmé pour un dépôt qui a changé de forme deux fois depuis, utilisé seulement pour l'orientation initiale. À régénérer après le commit de D-01.

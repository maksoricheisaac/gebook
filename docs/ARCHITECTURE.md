# Architecture GeBook

Ce document décrit l'architecture **telle qu'elle est**, pas telle qu'on
aimerait qu'elle soit. Il répond à trois questions : comment les données
circulent, qui a le droit de dépendre de qui, et où ajouter une fonctionnalité.

Pour installer et démarrer : [`../README.md`](../README.md). Pour les
conventions de travail : [`../CONTRIBUTING.md`](../CONTRIBUTING.md). Pour le
*pourquoi* du modèle multi-tenant :
[`AUDIT_V2_MULTI_TENANT.md`](AUDIT_V2_MULTI_TENANT.md).

## 1. Vue d'ensemble

**Trois** applications, chacune avec son `package.json`, son bundle, son image
et son domaine. `web/`, `admin/` et le code qu'elles partagent forment un espace
de travail pnpm à la racine du dépôt ; `api/` reste un projet indépendant, avec
son propre verrou.

```text
gebook/
├── api/     API NestJS 11 + Prisma 7 + PostgreSQL 17   api.gebook.org
├── web/    Next.js 16 (App Router) + React 19         gebook.org
├── admin/       Next.js 16 — back-office séparé            admin.gebook.org
└── packages/
    └── shared/  @gebook/shared — code commun à web/ et admin/
```

`admin/` est né du découpage de l'ancien groupe de routes
`web/app/(admin)/`, pour sortir le back-office du périmètre de confiance du
site public : processus, bundle, conteneur, origine et **cookie de session**
distincts. Les deux applications Next.js restent symétriques par ailleurs — même
stack, mêmes relais BFF, même façon de parler à l'API.

C'est aussi ce découpage qui a rendu `packages/shared` nécessaire : deux
applications distinctes appliquant les mêmes règles métier les dupliquaient
physiquement. Elles vivent désormais dans `@gebook/shared`, consommé par les
deux. Le pourquoi et l'ordre de bascule :
[`ADMIN_SEPARATION.md`](ADMIN_SEPARATION.md).

Une exception, délibérée : `session-cookie.ts` reste dupliqué dans chaque
application. C'est le seul fichier qui **doit** différer — c'est lui qui
cloisonne la session d'administration de celle du site public. Le mutualiser
reviendrait à défaire la séparation.

**Le flux de données est unidirectionnel, sans exception :**

```text
PostgreSQL → Prisma → service NestJS → contrôleur → HTTP
          → relais Next.js (app/api/*) ou Server Component → écran
```

Le frontend appelle l'API. L'API n'appelle jamais le frontend. La seule
exception apparente — les relais `app/api/*` — va dans le même sens : ce sont
des appels serveur-à-serveur du frontend vers l'API.

## 2. Comment l'authentification traverse les deux applications

C'est le point qui surprend le plus à la lecture, et il explique la forme de
plusieurs fichiers.

Le jeton de session vit dans un cookie `httpOnly` posé sur **l'origine du
frontend**, pas celle de l'API. Un `fetch` direct du navigateur vers l'API ne le
porterait donc jamais. D'où deux chemins :

| Qui appelle | Comment | Fichiers |
|---|---|---|
| Un **Server Component** | lit le cookie côté serveur et le retransmet à l'API | `src/lib/server/api.ts` (`apiFetch`), `src/lib/server/auth.ts` et les autres lecteurs serveur |
| Un **composant client** | appelle `/api/*` sur sa propre origine ; le relais BFF Next.js lit le cookie et le retransmet | `src/lib/server/bff-proxy.ts` (`app/api/*/[...path]/route.ts`), `src/lib/api/admin-api.ts` (`adminFetch`) |

Les relais ne contiennent **aucune logique métier** : ils transportent la
requête, le cookie de session, le cookie de tenant actif et l'en-tête `Origin`
(que l'`OriginGuard` de l'API vérifie sur toute écriture). Validation,
autorisation et écriture restent entièrement dans NestJS. C'est cette règle qui
garantit qu'aucune règle métier ne fuit vers le frontend.

### Le second facteur : deux parcours de connexion, une seule session

Aucune session n'est créée tant que le second facteur n'est pas validé. `login`
vérifie les identifiants puis renvoie l'un de trois états, et c'est l'état qui
détermine l'écran suivant :

| État renvoyé | Quand | Suite du parcours |
|---|---|---|
| `otp_required` | le compte n'a pas encore de TOTP | code à six chiffres envoyé par e-mail (`login_otps`), puis `POST /auth/login/verify` |
| `totp_required` | le compte a un TOTP confirmé | étape intermédiaire (`pending_logins`, 5 minutes, usage unique) matérialisée par un cookie `SameSite=Strict`, puis `POST /auth/login/totp` ou `/auth/login/recovery-code` |
| `verification_required` | l'adresse e-mail n'est pas vérifiée | renvoi vers la vérification d'e-mail |

L'OTP e-mail reste la voie des comptes non encore migrés ; il n'est **jamais**
proposé en repli à un compte protégé par TOTP, sans quoi le second facteur
deviendrait contournable par simple accès à la boîte mail. Un compte qui a perdu
son téléphone utilise l'un de ses dix codes de récupération (hachés en base,
usage unique), ou passe par la réinitialisation administrative
(`pnpm 2fa:reset`, tracée dans `activity_logs` sous `auth.2fa.admin_reset`).

Le secret TOTP est chiffré en base avec `TOTP_ENCRYPTION_KEY`, distincte de
`CREDENTIALS_ENCRYPTION_KEY` et conservée hors base. Il n'apparaît dans aucune
réponse après l'enrôlement : `TwoFactorStatusResponse` n'a tout simplement pas
de champ où le mettre.

## 3. Isolation multi-tenant : RLS PostgreSQL

Ce n'est pas un filtrage applicatif. Les tables portent des *policies* Row Level
Security forcées par `FORCE ROW LEVEL SECURITY`, et l'application se connecte
avec un rôle `NOSUPERUSER NOBYPASSRLS` créé par
[`../docker/postgres/init/01-app-role.sh`](../docker/postgres/init/01-app-role.sh).
Conséquence : même un bug applicatif ne peut pas faire traverser les policies.

Le contexte est posé **par transaction**, via
`set_config(nom, valeur, is_local => true)` :

```ts
// Pour un appel qui n'a pas déjà de transaction ouverte :
await this.prisma.withRlsContext(buildRlsContext(user, tenantId), async (tx) => { … });

// Dans une transaction déjà ouverte (paiements, commandes) :
await this.prisma.$transaction(async (tx) => {
  await this.prisma.applyRlsContext(tx, ctx);
  …
});
```

**Jamais hors transaction** : le pool réutilise les connexions entre requêtes,
et un `SET` non local ferait fuiter le contexte d'une requête vers la suivante.
Prisma ne supporte pas les transactions imbriquées — dans un bloc
`$transaction` existant, appeler `applyRlsContext`, pas `withRlsContext`.

Trois contextes existent (`src/prisma/rls-context.ts`) : `PUBLIC_CONTEXT`
(visiteur anonyme), un contexte d'utilisateur authentifié via
`buildRlsContext()`, et `SYSTEM_CONTEXT` pour un traitement de confiance
(webhook vérifié par signature, tâche interne).

## 4. Backend — structure et responsabilités

```text
api/src/
├── main.ts            Amorçage et sécurité transverse : helmet, CORS, cookie-parser,
│                      ValidationPipe global, filtre d'exception, trust proxy, rawBody.
│                      → ce qui vaut pour TOUTE requête. Jamais de règle métier.
├── app.module.ts      Composition seule : imports de modules, gardes globales.
│                      → aucun fournisseur métier ici.
├── config/            Contrat d'environnement. `validateEnvironment()` refuse le
│                      démarrage sur configuration invalide (voir §6).
├── prisma/            Unique point de connexion + propagation du contexte RLS.
│                      → pas de requête métier ici, elles vivent dans les services.
├── common/            Transverse pur, FEUILLE : filtre d'exception, crypto,
│                      fabrique d'erreurs de validation, rich-text,
│                      tenancy/ (contexte de tenant d'une requête : le type,
│                      les jeux de rôles, le décorateur @CurrentTenant).
│                      → n'importe RIEN depuis modules/.
│                      Y ranger toute primitive partagée par deux modules :
│                      la laisser dans celui qui l'a vue naître crée un cycle
│                      entre modules, que `lint:arch` refuse désormais.
├── generated/prisma/  Client Prisma généré. Jamais édité, jamais versionné.
└── modules/<domaine>/ Un dossier = un domaine métier, lisible seul.
```

### Les alias de chemins

| Alias | Cible | Pour quoi |
|---|---|---|
| `@/*` | `src/*` | rare : préférer un alias plus précis quand il existe |
| `@common/*` | `src/common/*` | le transverse pur |
| `@modules/*` | `src/modules/*` | franchir une frontière de module |
| `@prisma-client` | `src/generated/prisma/client` | le client Prisma |
| `@prisma-client/*` | `src/generated/prisma/*` | ses enums et types |

**La règle d'usage, qui est la pratique réelle du code** : un alias pour franchir
une frontière — de module, ou vers le transverse ; un chemin relatif à
l'intérieur d'un même module. Un `../` qui sort du dossier du module est le
signe qu'il manque un alias, ou que le fichier visé appartient à `common/`.

**Une seule déclaration, trois usages.** Les alias ne sont écrits qu'une fois,
dans `tsconfig.json`. Les trois mécanismes qui doivent les résoudre en dérivent :

| Quand | Quoi | Comment |
|---|---|---|
| Compilation, tests | `tsc`, `jest.config.cjs`, `jest-e2e.config.cjs` | `pathsToModuleNameMapper` lit `tsconfig.json` |
| Exécution de `dist/` | `pnpm build` | `tsc-alias` réécrit les chemins dans le JavaScript émis |
| Exécution en développement | `nest start` | `scripts/register-dist-paths.cjs`, chargé par `--exec` |

Deux mécanismes d'exécution sont nécessaires parce que `tsc-alias` réécrit des
fichiers déjà émis, ce que `nest start` ne produit pas : il exécute depuis
`dist/` sans repasser par le build complet.

### Les 19 modules

| Module | Responsabilité | Préfixes de route |
|---|---|---|
| `auth` | Session, OTP de connexion, double authentification TOTP et codes de récupération, vérification d'e-mail, Turnstile, throttle de connexion, gardes et décorateurs d'autorisation | `auth` |
| `tenants` | Espaces (éditeurs, collectifs), contexte de tenant actif, équipe, réglages et image de marque, conditions de distribution | `tenants`, `admin/tenant`, `admin/tenants`, `admin/team`, `distribution-terms` |
| `catalog` | Auteurs, catégories, œuvres et formats — lus et édités ensemble, côté public et côté admin | `works`, `admin/works`, `admin/authors`, `admin/categories` |
| `orders` | Commandes et lignes de commande | `admin/orders` |
| `payments` | Initiation, synchronisation de statut, webhooks, remboursement, simulation ; pilotes par prestataire | `webhooks`, `admin/payment-providers` |
| `payouts` | Reversements aux tenants, réservation de solde | `admin/payouts`, `admin/tenant/payouts` |
| `commissions` | Gel des montants à la commande, revenus auteurs, statistiques | `admin` |
| `library` | Bibliothèque du lecteur et téléchargement — le droit d'accès vient de `reader_library`, jamais de `orders` | `library` |
| `preview` | Pages d'aperçu d'un ouvrage, en sandbox, avec filigrane | `preview`, `admin/preview-settings` |
| `files` | Téléversement, stockage (pilote `local` ou `r2`), scan antivirus, service des fichiers publics | `public` |
| `settings` | Réglages du modèle économique et de l'aperçu | `admin/economic-settings` |
| `mail` | Envoi transactionnel. Sans configuration SMTP, journalise au lieu d'envoyer | — |
| `activity-log` | Journal des actions sensibles d'administration (`ActivityLogModule` exporte le service ; `AdminActivityLogModule` porte le contrôleur) | `admin/logs` |
| `contact` | Formulaire de contact public | `contact` |
| `setup` | Création du compte superadmin à l'installation | `setup` |
| `system` | Informations système réservées | `system` |
| `health` | Sonde de disponibilité (`/health`, 200 tant que le processus vit) et sonde de préparation (`/health/ready`, 503 si la base est inaccessible) | `health` |

### Les fichiers d'un module

```text
modules/<domaine>/
├── <domaine>.module.ts       déclare les dépendances autorisées du domaine
├── <domaine>.controller.ts   HTTP seulement : validation déclarative + délégation
├── <domaine>.service.ts      règles métier — UNE responsabilité par service
├── dto/                      entrées (class-validator) et types de réponse
│                             → un type de réponse ne sort jamais d'un .service.ts
├── guards/ decorators/       autorisation propre au domaine
├── drivers/                  (paiements, stockage) ports + adaptateurs substituables
└── *.spec.ts                 tests unitaires, à côté du code testé
```

**Les contrôleurs sont minces** : 82 lignes de moyenne sur 29 contrôleurs. Un
contrôleur déclare la route, les guards, le DTO d'entrée et le type de réponse,
puis délègue. S'il contient un `if` métier, il est au mauvais endroit.

### Autorisation : les guards

| Guard | Ce qu'il vérifie |
|---|---|
| `AuthGuard` | une session valide existe |
| `OptionalAuthGuard` | renseigne l'utilisateur s'il y en a un, sans exiger de session |
| `RolesGuard` | le rôle plateforme requis (`@Roles(...)`), **et** la 2FA active lorsque ce rôle est `admin` |
| `TenantAccessGuard` | l'appartenance au tenant actif et le rôle dans ce tenant |
| `OriginGuard` | l'en-tête `Origin` sur toute méthode d'écriture (`@SkipOriginCheck()` pour les exceptions, les webhooks) |
| `TurnstileGuard` | le CAPTCHA sur `register` et `login` — court-circuité en `NODE_ENV=test` |

Les décorateurs `@CurrentUser()` et `@CurrentTenant()` injectent
l'`AuthenticatedUser` et le `TenantContext` dans la signature de la méthode.

### Pilotes : prestataires de paiement et stockage

`payments/drivers/` contient un adaptateur par prestataire — aujourd'hui
SasPay (pay-in et payout), plus un `fake` pour le développement et les tests —
chacun avec son `.spec.ts`, derrière les interfaces `PaymentDriver` et
`PayoutDriver` et leurs registres.
Le reste de l'application **ne sait jamais** quel prestataire est actif : le code
du prestataire vient de la base (`Setting.default_payment_provider`), pas d'un
`if` dans un service.

Même principe pour le stockage : `local` (disque) ou `r2` (Cloudflare),
sélectionné par `STORAGE_DRIVER`.

C'est de l'architecture hexagonale appliquée **là où elle paie** — un
prestataire se remplace, une base de données non — et nulle part ailleurs.

## 5. Frontend — structure et responsabilités

```text
web/
├── app/                    Routage et composition de page UNIQUEMENT
│   ├── (site)/             pages publiques et compte lecteur, URL en français
│   ├── (admin)/            back-office
│   ├── (auth)/             connexion, inscription, vérification d'e-mail
│   └── api/*/[...path]/    relais authentifiés vers l'API — zéro métier
├── proxy.ts                filtre de session (convention Next 16, ex-middleware).
│                           Vérifie la seule PRÉSENCE du cookie : la validité
│                           reste contrôlée par la page via l'API.
└── src/
    ├── components/
    │   ├── ui/             briques génériques, sans connaissance du métier
    │   ├── admin/          écrans du back-office, groupés par domaine (`shell/`, `works/`, `authors/`, `categories/`, `orders/`, `payments/`, `payouts/`, `team/`, `settings/`)
    │   ├── catalog/ auth/ account/ layout/ preview/ payment/ providers/ motion/
    ├── hooks/              hooks réutilisés entre domaines
    └── lib/                organisé en 5 sous-dossiers (`api/`, `actions/`, `server/`, `shared/`, `utils/` — voir `src/lib/README.md`)
```

### `src/lib/` : cinq sous-dossiers par contexte d'exécution

Voir [`../web/src/lib/README.md`](../web/src/lib/README.md). La séparation
en sous-dossiers empêche l'import accidentel de code serveur (`cookies()`) dans
un composant `"use client"` :

| Sous-dossier | Marqueur | Exemples | Importable depuis un composant client ? |
|---|---|---|---|
| `api/` | `"use client"` | `browser-api.ts`, `admin-api.ts`, `account-api.ts`, `author-api.ts` | oui |
| `actions/` | `"use server"` | `auth-actions.ts`, `order-actions.ts` | oui (appel) |
| **`server/`** | `cookies()` / serveur seul | `api.ts`, `auth.ts`, `bff-proxy.ts`, `orders.ts`, `library.ts`, `tenant.ts` | **non — casse le build** |
| `shared/` | isomorphe | `api-types.ts`, `auth-shared.ts`, `cart-shared.ts`, `order-transitions.ts` | oui |
| `utils/` | utilitaires purs | `format.ts`, `slugify.ts`, `utils.ts`, `assets.ts` | oui |

`server/auth.ts`, `actions/auth-actions.ts` et `shared/auth-shared.ts` sont
trois responsabilités distinctes dans des dossiers distincts.

## 6. Configuration : échouer au démarrage, jamais en production

`config/environment.ts` décrit tout ce que l'application lit dans son
environnement, et `validateEnvironment()` **refuse le démarrage** si :

- une variable obligatoire manque ou a un format invalide ;
- `APP_DEBUG` est actif alors que `NODE_ENV=production` ;
- un secret a gardé sa valeur de développement (webhook de paiement, jeton
  d'installation, clé de chiffrement, clé Turnstile) ;
- `CREDENTIALS_ENCRYPTION_KEY` ou `TOTP_ENCRYPTION_KEY` ne représente pas
  exactement 32 octets ;
- `SASPAY_API_URL` n'est pas en HTTPS en production ;
- `SASPAY_API_KEY` est une clé de production (`sk_live_`) hors production ;
- `STORAGE_DRIVER=r2` sans les quatre identifiants Cloudflare.

`PAYMENT_ENV` est **indépendant** de `NODE_ENV` : un serveur en production peut
délibérément rester en `sandbox` tant que les identifiants réels des
prestataires ne sont pas fournis.

Un mauvais réglage doit se découvrir au démarrage, pas au premier paiement d'un
lecteur.

## 7. Règles de dépendance

```text
main.ts → app.module.ts → modules/*
modules/*  →  common, config, prisma, generated      toujours permis
modules/*  →  modules/<autre>                         permis, déclaré dans le .module.ts
common, config, prisma  →  modules/*                  INTERDIT
```

`auth` est le socle : 44 fichiers importent `auth.types.ts`, 25 importent
`auth.guard.ts`. C'est la forme attendue — des feuilles très partagées, pas des
cycles.

Le dépôt n'a **aucune dépendance circulaire**, dans les deux applications. Quand
deux modules ont besoin du même type ou de la même constante, la réponse est de
le placer dans un fichier feuille — comme `tenants/tenant-context.ts`, importé
par `commissions` sans que cela crée de cycle.

## 8. Où ajouter une fonctionnalité

### Une nouvelle route d'API dans un domaine existant

1. Le DTO d'entrée dans `modules/<domaine>/dto/`, avec ses décorateurs
   `class-validator`. Le `ValidationPipe` global retire puis **refuse** tout
   champ non déclaré : rien à écrire pour cela.
2. Le type de réponse dans `modules/<domaine>/dto/*.response.ts`. Vérifier
   qu'aucun `passwordHash` ni `storagePath` n'y figure.
3. La règle métier dans un service du domaine. Si le service dépasse déjà
   plusieurs responsabilités, en créer un nouveau plutôt que l'allonger.
4. Les accès base passent par `PrismaService`, **dans un contexte RLS**
   (`withRlsContext`, ou `applyRlsContext` dans une transaction existante).
5. La méthode du contrôleur : route, guards, `@CurrentUser()` /
   `@CurrentTenant()`, DTO, type de retour, puis délégation. Rien d'autre.
6. Le fournisseur dans le `.module.ts` du domaine s'il est nouveau.
7. Un `*.spec.ts` à côté du service. Pour un flux complet, une suite
   `test/*.e2e-spec.ts` — rejouable (voir `CONTRIBUTING.md`).
8. `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

### Un nouveau domaine métier

Ne créer un module que si le domaine a ses propres entités et son propre cycle
de vie. Auteurs, catégories et œuvres tiennent dans un seul module parce
qu'ils se lisent et s'éditent ensemble ; quatre modules auraient produit des
imports croisés permanents. À l'inverse, `admin/*` n'est jamais un module :
ce sont les mêmes entités avec d'autres routes et d'autres guards, donc un
sous-dossier `admin/` dans le module du domaine.

Ensuite : créer `modules/<domaine>/` avec la structure du §4, déclarer le module
dans `app.module.ts`, et n'importer que ce dont il a besoin.

### Un changement de schéma de base

1. Modifier `prisma/schema.prisma`.
2. `pnpm run db:migrate` pour générer la migration en développement.
3. **Si la table contient des données de tenant, ajouter ses policies RLS dans
   la migration.** Une table sans policy est soit publique, soit une faille.
4. Mettre à jour `prisma/seed.ts` si la nouvelle structure a des données de
   référence — les rôles, par exemple, ne viennent d'aucune migration.
5. Ne **jamais** modifier une migration déjà appliquée, pas même un commentaire :
   Prisma en stocke une somme de contrôle, et `migrate deploy` échouerait sur
   toute base existante.

### Un nouveau prestataire de paiement

1. Un adaptateur dans `payments/drivers/`, implémentant `PaymentDriver` et/ou
   `PayoutDriver`, avec son `*-errors.ts` si ses codes d'erreur méritent une
   traduction.
2. L'enregistrer dans le registre correspondant.
3. Son `.spec.ts` — les pilotes existants en ont un.
4. Aucune autre partie de l'application ne doit avoir à changer. Si c'est le
   cas, c'est que de la logique de prestataire a fui hors du pilote.
5. Documenter l'intégration dans `docs/`, comme [`SASPAY.md`](SASPAY.md).

### Un nouvel écran de back-office

1. La route sous `app/(admin)/admin/<chemin-en-français>/`.
2. Le composant dans le sous-dossier domaine de `src/components/admin/<domaine>/` (avec schéma `*.schema.ts` et hook `use-*.ts` séparés si le formulaire est complexe).
3. Les appels passent par `adminFetch` de `src/lib/api/admin-api.ts` — donc par le
   relais `/api/admin/*`, jamais directement vers `NEXT_PUBLIC_API_URL`, qui ne
   verrait qu'un visiteur anonyme.
4. Les formulaires : `react-hook-form` + un schéma `zod`. Pour lire un champ
   pendant la saisie, `useWatch({ control, name })` et **non** le `watch()`
   rendu par `useForm()` — ce dernier fait renoncer le React Compiler à
   compiler le composant entier.
5. Les fonctions pures extraites méritent un test Vitest à côté d'elles.

## 9. Ce que cette architecture ne fait pas, volontairement

- **Pas de couche `repositories/` au-dessus de Prisma** ([ADR-001](adr/001-no-repository-layer.md)). Prisma *est* la couche
  d'accès aux données ; en ajouter une seconde ne ferait que recopier ses
  signatures.
- **Pas de module par table** ([ADR-002](adr/002-modular-domains.md)). Un module suit un domaine, pas un schéma.
- **Pas de Clean Architecture ni d'hexagonal généralisés.** Sur ~53 000 lignes,
  des couches supplémentaires coûteraient plus en lecture qu'elles
  n'apporteraient en découplage. L'hexagonal est appliqué aux pilotes de
  paiement et de stockage ([ADR-004](adr/004-payment-storage-drivers.md)), là où un adaptateur se remplace réellement.
- **Pas d'espace de travail unifié couvrant `api/`.** `web/`, `admin/` et
  `packages/shared` en partagent un ; l'API garde le sien. Elle ne consomme
  aucun paquet commun, et l'y faire entrer n'ajouterait qu'un verrou plus lourd
  à résoudre. Les contrats d'API consommés par les deux frontends sont
  centralisés dans `packages/shared/src/domain/api-types.ts`.

Ces absences sont des décisions. Les défaire demande une raison écrite dans [`adr/`](adr/).

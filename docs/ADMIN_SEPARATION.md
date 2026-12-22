# Séparation du back-office

> État : la séparation est **faite**. `admin/` est la seule application
> d'administration ; l'ancien groupe de routes `web/app/(admin)/` a été
> **retiré le 2026-12-22**, en même temps que l'extraction de `@gebook/shared`.
> Le site public n'expose plus aucune route `/admin`, et il n'existe donc plus
> d'autre adresse où administrer la plateforme — voir « Bascule » et
> « État vérifié » en fin de document.

## Pourquoi

Le back-office vivait dans le groupe de routes `(admin)` de l'application
publique : même processus Next.js, même bundle, même conteneur, même origine.
Trois conséquences qui ne se corrigent pas depuis l'intérieur de cette
application :

1. **Un périmètre de confiance commun.** Une injection de script sur n'importe
   quelle page publique — une fiche de livre, un avis de lecteur — s'exécute sur
   la même origine que l'administration, avec le même cookie de session dans le
   même pot.
2. **Un cycle de vie commun.** Un déploiement ou une panne du site public
   emporte l'administration, et réciproquement.
3. **Une surface commune.** Le bundle public embarquait les chemins de code du
   back-office ; son interface était servie, même protégée, depuis le domaine
   que tout le monde visite.

## Ce que `admin/` est

Une **application Next.js à part entière**, au même rang que `web/` : son
`package.json`, son `Dockerfile`, son image, son conteneur, son sous-domaine.

Depuis l'extraction de `@gebook/shared`, `admin/` et `web/` ne sont plus des
projets pnpm séparés : ce sont deux paquets d'un même espace de travail piloté
depuis la racine du dépôt, avec un seul `pnpm-lock.yaml` et un seul
`node_modules` hissé. Seul `api/` reste un projet pnpm indépendant, avec son
propre verrou et son propre contexte de build.

```text
gebook/
├── api/              API NestJS      api.gebook.org     (projet pnpm indépendant)
├── web/              Site public     gebook.org
├── admin/            Back-office     admin.gebook.org
└── packages/shared/  Code métier partagé par web/ et admin/
```

Les deux applications Next.js parlent à l'API et à rien d'autre. **Aucune
n'accède à PostgreSQL** : ni client Prisma, ni variable de base de données, ni
dépendance de compose vers `database`.

### Routes

Le préfixe `/admin` a disparu : l'application est servie à la racine de son
propre domaine. `admin.gebook.org/oeuvres`, et non
`admin.gebook.org/admin/oeuvres`.

| Groupe de routes | Contrôle d'accès | Contenu |
|---|---|---|
| `app/(dashboard)/` | `requireAdminAccess()` | Les 18 pages de gestion |
| `app/(auth)/` | aucun — c'est voulu | Connexion, second facteur, mot de passe oublié |
| `app/(securite)/` | `requireUser()` seul | Activation du second facteur, accès refusé |
| `app/api/` | relais BFF | `admin`, `account`, `media`, `preview` |

`(securite)` est un groupe distinct de `(dashboard)` pour une raison précise :
`requireAdminAccess()` y redirige un administrateur dont la double
authentification n'est pas encore active. Si ces pages vivaient dans
`(dashboard)`, la cible de la redirection repasserait par la condition qui l'a
déclenchée — une boucle infinie.

## Cloisonnement de la session

C'est le cœur de la séparation, et la décision la plus structurante.

**Le cookie de session de l'administration est distinct de celui du site
public.** Une session de lecteur obtenue sur `gebook.org` n'ouvre rien sur
`admin.gebook.org`, et une faille de script sur le site public ne peut pas
atteindre la session d'administration.

Deux noms cohabitent, et la distinction est volontaire :

| Constante | Valeur (production) | Qui la voit |
|---|---|---|
| `SESSION_COOKIE_NAME` | `__Host-gebook_admin_session` | le navigateur |
| `API_SESSION_COOKIE_NAME` | `__Host-gebook_session` | l'API NestJS |

Le navigateur conserve le jeton sous le premier nom. Chaque appel serveur vers
l'API le réémet sous le second. **L'API n'a donc rien à connaître de ce
cloisonnement** : c'est un détail de transport, propre au navigateur, et aucune
ligne de `api/` n'a été modifiée pour cela.

Pourquoi un nom distinct alors que le préfixe `__Host-` cloisonne déjà par
hôte : parce qu'en **développement** le site public (`localhost:3000`) et le
back-office (`localhost:3002`) partagent l'hôte `localhost`, et **les ports ne
cloisonnent pas les cookies**. Sans nom distinct, se connecter au back-office
écraserait la session du site public, et réciproquement.

Le même traitement s'applique au cookie de l'étape intermédiaire de connexion
(second facteur en attente) et à l'espace de travail actif. Voir
[`admin/src/lib/shared/session-cookie.ts`](../admin/src/lib/shared/session-cookie.ts),
qui porte le raisonnement complet.

## Ce qui protège réellement l'administration

Par ordre croissant d'autorité — seule la dernière ligne protège les données :

1. **`admin/proxy.ts`** vérifie la seule *présence* du cookie et renvoie les
   visiteurs anonymes vers `/connexion`. Ce n'est pas un contrôle : un cookie
   inventé de toutes pièces franchit cette étape. Il évite un aller-retour vers
   l'API, rien de plus.
2. **`requireAdminAccess()`**, dans `(dashboard)/layout.tsx`, interroge l'API :
   session encore valide, compte non bloqué, rôle plateforme ou adhésion de
   tenant. Un compte sans droits part vers `/acces-refuse`.
3. **L'API NestJS** — `AuthGuard`, `RolesGuard`, `OriginGuard`,
   `TenantAccessGuard` et les politiques RLS de PostgreSQL. **C'est la seule
   autorité.** Un appel direct à l'API avec un cookie valide mais sans droits
   est refusé, que le back-office s'affiche ou non.

Vérifié sur l'image construite : un cookie `__Host-gebook_admin_session`
forgé obtient une page d'erreur de 8 Ko sans un seul lien de navigation
d'administration — jamais un tableau de bord.

## Code métier partagé — `@gebook/shared`

`admin/` et `web/` appliquent les mêmes règles métier : transitions de commande,
statuts d'œuvre, libellés, types d'API, formatage. Jusqu'à l'extraction, ces
**vingt-quatre fichiers étaient physiquement dupliqués**, ce que le brief de
migration interdit explicitement.

Le compromis d'alors était un garde-fou de parité, `check-shared-parity.mjs`,
qui comparait seize de ces fichiers octet pour octet et faisait échouer la CI à
la moindre divergence. Il a rempli son office, mais il ne corrigeait rien — et
il était incomplet : `cart-shared.ts` et `crop-image.ts` étaient dupliqués à
l'identique sans y figurer.

Ces fichiers vivent désormais dans [`packages/shared`](../packages/shared/),
publié dans l'espace de travail sous le nom `@gebook/shared` et consommé par les
deux applications. Le script de parité a été supprimé : il n'a plus de
duplication à surveiller.

```text
packages/shared/src/domain/   règles et types métier
packages/shared/src/utils/    fonctions pures sans notion de domaine
```

L'extraction a demandé de placer `web/` et `admin/` sous une **racine pnpm
commune**, ce qui change deux choses au déploiement :

- le **contexte de build** des deux images Next.js est désormais la racine du
  dépôt, et non plus le dossier de l'application (`-f web/Dockerfile .`) ;
- `outputFileTracingRoot` est posé dans les deux `next.config.ts`. Sans lui, le
  build autonome réussit et l'image démarre, puis échoue à la première page qui
  touche au code partagé — `MODULE_NOT_FOUND`, à l'exécution seulement.

### Ce qui reste volontairement dupliqué

**`session-cookie.ts`.** C'est le seul fichier qui *doit* différer : c'est lui
qui cloisonne la session d'administration de celle du site public. Le
mutualiser reviendrait à défaire la séparation que ce document décrit.

**Les primitives d'interface** (`src/components/ui/`), copiées sans garde-fou :
ce sont des composants générés par shadcn, dont le modèle de distribution *est*
la copie par application. Ce n'est pas de la logique métier.

## Déploiement

Service `admin` dans `docker-compose.yml`, sur le modèle de `frontend` :

- **Build** : contexte `./admin`, cible `runtime`, image multi-étages, exécution
  sous l'utilisateur `node`, sortie `standalone`.
- **Réseaux** : `internal` (pour joindre `backend`) et `dokploy-network` (pour
  Traefik). Jamais d'accès à `database`.
- **Port** : 3000 dans le conteneur, comme `frontend` — seule la publication les
  distingue. En local, `ADMIN_PORT` (3002 par défaut).
- **Healthcheck** : `GET /connexion`, et non `/`. La racine redirige (307) puis
  exige une session ; `/connexion` répond 200 sans session et sans toucher à
  l'API. C'est donc le seul point qui teste « ce conteneur sert des pages »
  plutôt que « l'API est joignable ».

### Variables à renseigner

| Variable | Valeur | Pourquoi |
|---|---|---|
| `ADMIN_DOMAIN` | `admin.gebook.org` | Règle `Host(...)` de Traefik. Nom d'hôte nu, sans schéma. Doit pointer (enregistrement A) vers le serveur **avant** le premier déploiement, sinon Let's Encrypt ne délivre pas le certificat. |
| `CORS_ORIGINS` | `https://gebook.org,https://admin.gebook.org` | **Deux origines désormais.** `OriginGuard` compare la chaîne entière : un back-office absent de cette liste se verra refuser toute écriture. |

`CORS_ORIGINS` alimente à la fois le CORS d'Express et `OriginGuard` — une seule
source de vérité, aucune modification de code côté API.

### Intégration continue

`.github/workflows/ci.yml` (le pipeline réellement exécuté) :

- `admin-verify` : lint, typecheck, tests, build ;
- `shared-verify` : lint, barrière architecturale, typecheck et tests de
  `@gebook/shared` — exécutés **une seule fois**, là où les deux applications
  rejouaient les mêmes six fichiers de test sur deux copies des sources ;
- `admin` ajouté à la matrice `image` (build + analyse Trivy HIGH/CRITICAL),
  avec son contexte de build et son Dockerfile explicites ;
- la matrice `audit` compte deux entrées et non trois : `web`, `admin` et
  `@gebook/shared` partagent un verrou unique, donc un seul audit les couvre.

`.gitlab-ci.yml` a reçu les mêmes jobs. Ce fichier **n'est pas exécuté** — le
dépôt est sur GitHub — mais son en-tête exige que toute modification soit portée
dans les deux.

## Bascule

**L'ancien back-office a été retiré de `web/`** (étape 6 ci-dessous, faite le
2026-12-22). Le site public n'expose plus aucune route `/admin` : les liens
« Administration » et « Mon espace éditeur » pointent vers `NEXT_PUBLIC_ADMIN_URL`,
dérivée de `ADMIN_DOMAIN` au build.

Il n'y a donc plus de filet : si `admin.gebook.org` ne répond pas, il n'existe
plus d'autre adresse où administrer la plateforme. Le retour arrière est un
`git revert` du commit de suppression, suivi d'un redéploiement de `web`.

Ordre d'origine, conservé pour mémoire :

1. Faire pointer `admin.gebook.org` vers le serveur Dokploy (enregistrement A).
2. Ajouter `ADMIN_DOMAIN` et la seconde origine de `CORS_ORIGINS` dans les
   variables Dokploy, puis **redémarrer `backend`** — `CORS_ORIGINS` est lu au
   démarrage.
3. Déployer le service `admin`. Vérifier le certificat TLS et `/connexion`.
4. Rejouer en navigateur, sur le nouveau domaine, un parcours complet par rôle :
   administrateur de plateforme, membre de tenant, et un compte lecteur — qui
   doit atterrir sur `/acces-refuse`.
5. Vérifier que se connecter au back-office **ne déconnecte pas** une session de
   lecteur ouverte sur `gebook.org`, et inversement.
6. **Fait.** Retrait de `web/app/(admin)/`, `web/app/(securite)/`,
   `web/src/components/admin/`, du relais `web/app/api/admin/`, des clients
   `admin-api.ts`/`admin-upload.ts` et de l'entrée `/admin/:path*` du `matcher`
   de `web/proxy.ts`.

   Six fichiers ont été **conservés** : ils servaient aussi hors du
   back-office. `two-factor-manager` et son schéma ont rejoint
   `components/account/` (la page « Sécurité » de l'espace lecteur en dépend),
   `date-range-picker` et `revenue-chart` ont rejoint `components/author/`, et
   `AdminPanel` est devenu la primitive `components/ui/panel.tsx`.

## État vérifié

Exécuté sur ce dépôt, le 2026-12-22, après l'extraction de `@gebook/shared` et
le retrait du back-office hérité de `web/` :

| Contrôle | Commande | Résultat |
|---|---|---|
| Typecheck | `pnpm --filter admin run typecheck` | aucune erreur |
| Lint | `pnpm --filter admin lint` | aucune erreur, aucun avertissement |
| Tests | `pnpm --filter admin test` | 73 tests, 14 fichiers, tous passés |
| Tests du code partagé | `pnpm --filter @gebook/shared test` | 45 tests, 6 fichiers, tous passés |
| Build | `pnpm --filter admin build` | 28 routes |
| Image Docker | `docker build -f admin/Dockerfile .` | construite, conteneur `healthy` |
| Healthcheck | `docker run` + `docker inspect` | `healthy` |
| Redirection anonyme | `curl /oeuvres` | 307 → `/connexion?retour=%2Foeuvres` |
| Page de connexion | `curl /connexion` | 200 |
| En-tête `X-Robots-Tag` | `curl -D -` | `noindex, nofollow` |
| Cookie forgé | `curl --cookie` | page d'erreur, aucun lien d'administration |
| Retrait côté site public | `curl /admin` sur l'image `web` | **404** — plus aucune route d'administration |
| Code partagé à l'exécution | `curl /panier` sur l'image `web` | 200 — `@gebook/shared` résolu dans l'image autonome |

**Non vérifié**, faute d'API et de base joignables dans cet environnement : la
connexion réelle d'un administrateur, le parcours du second facteur, et le
cloisonnement effectif des deux sessions en navigateur. Ce sont les étapes 4 et
5 de la bascule.

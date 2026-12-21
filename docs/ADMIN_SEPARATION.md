# Séparation du back-office

> État : le back-office existe désormais **deux fois**. `admin/` est la nouvelle
> application indépendante ; `web/app/(admin)/` est l'ancien groupe de
> routes, **toujours en service et inchangé**. La bascule n'est pas faite — voir
> « Bascule » en fin de document. Rien n'a été supprimé.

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

Un **troisième projet pnpm indépendant**, au même rang que `api/` et
`web/` : son `package.json`, son `pnpm-lock.yaml`, son `node_modules`, son
`Dockerfile`, son image, son conteneur, son sous-domaine.

```text
gebook/
├── api/     API NestJS            api.gebook.org     (inchangé)
├── web/    Site public           gebook.org         (inchangé)
└── admin/       Back-office           admin.gebook.org   (nouveau)
```

Les trois parlent à l'API et à rien d'autre. **Aucune des deux applications
Next.js n'accède à PostgreSQL** : ni client Prisma, ni variable de base de
données, ni dépendance de compose vers `database`.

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

## Duplication du code métier — compromis assumé

`admin/` étant une application distincte, elle ne partage ni bundle ni
`node_modules` avec `web/`. Les règles métier communes — transitions de
commande, statuts d'œuvre, libellés, types d'API — y sont donc **physiquement
dupliquées**, ce que le brief de migration interdit explicitement.

Le garde-fou est
[`admin/scripts/check-shared-parity.mjs`](../admin/scripts/check-shared-parity.mjs) :
il compare 16 fichiers **octet pour octet** entre `web/` et `admin/` et
échoue si l'un diverge. La CI l'exécute en premier, avant même l'installation
des dépendances. La duplication n'est donc jamais silencieuse : toute
modification doit être portée des deux côtés, sous peine de rompre le pipeline.

`session-cookie.ts` est volontairement hors de cette liste : c'est précisément
le fichier qui **doit** différer.

**Ce n'est pas une solution, c'est un filet.** La correction est d'extraire ces
fichiers dans un paquet d'espace de travail partagé (`packages/shared`) consommé
par les deux applications. Elle n'a pas été faite ici parce qu'elle suppose de
placer `web/` et `admin/` sous une racine pnpm commune, ce qui change le
contexte de build de `web/Dockerfile` (aujourd'hui `./web`) et son
installation depuis le lockfile — soit toucher au déploiement d'une application
qui fonctionne. À traiter comme un chantier à part entière, pas en passant.

Les primitives d'interface (`src/components/ui/`) sont, elles, copiées sans
garde-fou : ce sont des composants générés par shadcn, dont le modèle de
distribution *est* la copie par application. Ce n'est pas de la logique métier.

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

- `admin-verify` : parité du code partagé, lint, typecheck, tests, build ;
- `admin` ajouté aux matrices `audit` (`pnpm audit --prod --audit-level high`)
  et `image` (build + analyse Trivy HIGH/CRITICAL).

`.gitlab-ci.yml` a reçu les mêmes jobs. Ce fichier **n'est pas exécuté** — le
dépôt est sur GitHub — mais son en-tête exige que toute modification soit portée
dans les deux.

## Bascule

L'ancien back-office (`web/app/(admin)/`) n'a pas été retiré, et c'est
délibéré : il sert encore. Ordre à respecter :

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
6. Seulement ensuite : retirer `web/app/(admin)/`,
   `web/src/components/admin/`, le relais `web/app/api/admin/` et
   l'entrée `/admin/:path*` du `matcher` de `web/proxy.ts`. Retirer alors
   `admin/scripts/check-shared-parity.mjs` de la CI n'aurait aucun sens : la
   parité porte sur `src/lib/shared/`, qui reste utilisé par le site public.

Tant que l'étape 6 n'est pas faite, le back-office reste joignable aux deux
adresses. Ce n'est pas une faille — les deux passent par les mêmes gardes
d'API — mais c'est une surface à refermer, et un retour arrière immédiat tant
qu'elle est ouverte.

## État vérifié

Exécuté sur ce dépôt, le 2026-12-21 :

| Contrôle | Commande | Résultat |
|---|---|---|
| Parité du code partagé | `node admin/scripts/check-shared-parity.mjs` | 16 fichiers identiques |
| Typecheck | `pnpm run typecheck` | aucune erreur |
| Lint | `pnpm lint` | aucune erreur, aucun avertissement |
| Tests | `pnpm test` | 118 tests, 20 fichiers, tous passés |
| Build | `pnpm build` | 28 routes |
| Image Docker | `docker build ./admin` | construite |
| Healthcheck | `docker run` + `docker inspect` | `healthy` |
| Redirection anonyme | `curl /oeuvres` | 307 → `/connexion?retour=%2Foeuvres` |
| Page de connexion | `curl /connexion` | 200 |
| En-tête `X-Robots-Tag` | `curl -D -` | `noindex, nofollow` |
| Cookie forgé | `curl --cookie` | page d'erreur, aucun lien d'administration |

**Non vérifié**, faute d'API et de base joignables dans cet environnement : la
connexion réelle d'un administrateur, le parcours du second facteur, et le
cloisonnement effectif des deux sessions en navigateur. Ce sont les étapes 4 et
5 de la bascule.

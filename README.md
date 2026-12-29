# GeBook

Plateforme d'édition et de vente d'ouvrages, sur Next.js, NestJS et PostgreSQL.
Ce document explique comment démarrer et travailler sur le projet.

Pour comprendre l'architecture avant d'y toucher :
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Pour les conventions de travail :
[`CONTRIBUTING.md`](CONTRIBUTING.md).

Pour le **pourquoi** des décisions et pour savoir quel document fait foi,
l'index [`docs/README.md`](docs/README.md) — notamment
[`docs/AUDIT_V2_MULTI_TENANT.md`](docs/AUDIT_V2_MULTI_TENANT.md) pour l'isolation
multi-tenant. Les audits en lecture seule vivent sous [`reports/`](reports/).

## Architecture

```text
gebook/
├── api/     API NestJS + Prisma + PostgreSQL          api.gebook.org
├── web/    Next.js — site public et espaces connectés gebook.org
├── admin/       Next.js — back-office séparé               admin.gebook.org
├── packages/
│   └── shared/  code partagé par web/ et admin/ (@gebook/shared)
├── docker/      Caddyfile, script du rôle applicatif PostgreSQL
├── docs/        documentation technique — voir docs/README.md pour l'index
│   └── history/ instantanés datés, non maintenus
└── reports/     audits en lecture seule
```

Le flux de données est toujours le même, sans exception :

```text
PostgreSQL → Prisma → service NestJS → API HTTP → Next.js → écran
```

Aucune donnée métier n'est écrite en dur dans le code. Les données de développement
vivent uniquement dans `api/prisma/seed.ts`.

`web/`, `admin/` et `packages/shared` forment un **espace de travail pnpm**, dont
la racine est ce dossier : un seul verrou de dépendances, et le code commun aux
deux applications (règles métier, types d'API, formatage) vit dans
`@gebook/shared` au lieu d'y être dupliqué.

Elles restent pour autant **séparées là où cela compte** : chacune a son bundle,
son image Docker, son conteneur, son domaine et son **cookie de session**. Le
partage porte sur des fonctions pures et des types, jamais sur la session ni sur
le périmètre de confiance.

`api/` reste un projet pnpm **indépendant**, avec son propre verrou : il ne
partage aucun paquet avec les deux applications Next.js.

```bash
pnpm install                       # à la racine : installe les trois paquets
pnpm --filter web run dev          # site public  — port 3000
pnpm --filter admin run dev        # back-office  — port 3002
pnpm --filter @gebook/shared test  # tests du code partagé
```

## Prérequis

- Node.js 24 — la version du fichier [`.nvmrc`](.nvmrc) à la racine (`nvm use`).
  C'est aussi celle des deux images Docker et de la CI : travailler sur une autre
  version expose à voir passer en local ce qui échoue en intégration, `argon2`
  étant un module natif compilé ;
- pnpm 10 ;
- PostgreSQL 17 — la version utilisée par `docker-compose.yml` et la CI.

## Démarrage

### 1. Base de données

Créer une base PostgreSQL vide, puis renseigner `DATABASE_URL` dans `api/.env`.

### 2. Backend

```bash
cd api
cp .env.example .env        # puis adapter les valeurs
pnpm install
pnpm db:generate            # génère le client Prisma
pnpm db:migrate             # applique les migrations
pnpm db:seed                # données de référence de la plateforme
pnpm db:dev-data            # catalogue de développement (jamais en production)
pnpm start:dev              # http://localhost:3001 (Swagger UI : /docs hors prod)
```

Vérification : `curl http://localhost:3001/health/ready` (ou `/health`) doit répondre
`{"status":"ok","database":"up",…}`.

### 3. Frontend

```bash
cd web
cp .env.example .env.local
pnpm install
pnpm dev                    # http://localhost:3000
```

### 4. Back-office

Application Next.js **indépendante**, servie sur son propre sous-domaine en
production. Elle se lance comme le frontend, sur un autre port :

```bash
cd admin
pnpm install
pnpm dev                    # http://localhost:3002
```

Sa session est cloisonnée de celle du site public : le cookie porte un nom
distinct, ce qui est **indispensable en local** puisque les deux applications y
partagent l'hôte `localhost` et que les ports ne cloisonnent pas les cookies.
Se connecter à l'une ne déconnecte donc pas l'autre. Voir
[`docs/ADMIN_SEPARATION.md`](docs/ADMIN_SEPARATION.md).

## Variables d'environnement

Toutes les variables du backend sont **validées au démarrage** : une valeur manquante
ou invalide empêche l'API de démarrer, plutôt que de la laisser tourner à moitié
configurée. Le démarrage est également refusé si `APP_DEBUG` est actif alors que
`NODE_ENV` vaut `production`.

| Application | Variable | Rôle |
|---|---|---|
| backend | `NODE_ENV` | `development`, `test` ou `production` |
| backend | `PORT` | Port d'écoute de l'API (3001 par défaut) |
| backend | `DATABASE_URL` | Chaîne de connexion PostgreSQL |
| backend | `CORS_ORIGINS` | Origines autorisées, séparées par des virgules — jamais `*` |
| backend | `APP_DEBUG` | Traces détaillées, interdit en production |
| backend | `PAYMENT_WEBHOOK_SECRET` | Secret de signature des notifications de paiement (32 caractères minimum) |
| backend | `CREDENTIALS_ENCRYPTION_KEY` | Chiffre les identifiants de prestataire de paiement (32 octets hexadécimaux) |
| backend | `TOTP_ENCRYPTION_KEY` | Chiffre les secrets TOTP de la double authentification (32 octets hexadécimaux) |
| frontend | `NEXT_PUBLIC_API_URL` | URL de l'API NestJS |
| admin | `NEXT_PUBLIC_API_URL` | URL de l'API NestJS |

`PAYMENT_WEBHOOK_SECRET` possède une valeur de développement par défaut, pour que le
prestataire de simulation fonctionne sans configuration. Le démarrage en production
est refusé tant qu'elle n'a pas été remplacée. Il en va de même pour les deux clés
de chiffrement, qui doivent rester **distinctes** l'une de l'autre : générer chacune
avec `openssl rand -hex 32`. Perdre `TOTP_ENCRYPTION_KEY` rend tous les secrets TOTP
illisibles — les comptes concernés doivent repasser par `pnpm 2fa:reset`.

`.env` et `.env.local` ne sont jamais versionnés. Seuls les `.env.example` le sont, et
ils ne contiennent que des valeurs factices.

## Base de données

Le schéma transpose fidèlement les 20 tables de `database/schema.sql` (MySQL) vers
PostgreSQL. Les points à ne pas perdre de vue sont commentés directement dans
`api/prisma/schema.prisma`.

Deux écarts assumés par rapport au SQL d'origine, tous deux documentés dans le schéma :

- les clés primaires sont des **UUID v7** plutôt que des entiers séquentiels ;
- `payments` reçoit une **clé d'idempotence** propre à GeBook.

### Migrations

Les migrations sont la seule source de vérité de l'évolution de la base. `db push`
n'est pas utilisé.

```bash
pnpm db:migrate             # développement : crée et applique une migration
pnpm db:deploy              # production : applique les migrations existantes
```

Certaines garanties n'ont pas d'équivalent Prisma et sont écrites à la main dans
`prisma/migrations/*_check_constraints/migration.sql` : les **8 contraintes `CHECK`**
qui protègent l'intégrité financière (montants positifs, quantité strictement
positive, plafond des commissions en pourcentage). Elles ne doivent jamais être
supprimées sans décision métier explicite.

### Seed

```bash
pnpm db:seed
```

Idempotent : il peut être relancé sans rien dupliquer. Il installe les **données de
référence de la plateforme**, et rien d'autre : 3 rôles, 5 catégories, 2 prestataires
de paiement, les réglages, la règle de commission générale et les conditions de
distribution.

Ni compte, ni espace, ni auteur, ni œuvre. Le seed est rejoué à chaque déploiement,
production comprise : il n'a pas le droit d'y créer des données de démonstration. Un
tenant de démonstration semé par ce fichier a déjà existé ici, et il a fallu une
migration entière pour le retirer d'une base de production — lire
`prisma/migrations/20260906010000_remove_seed_demo_tenant/migration.sql` avant toute
envie de l'y ramener.

### Jeu de données de développement

```bash
pnpm db:dev-data            # crée ou met à jour
pnpm db:dev-data -- --reset # supprime exactement ce qu'elle a créé
```

Ce que le seed n'a pas le droit de poser, mais dont le développement local a besoin :
3 comptes vérifiés, 2 espaces (une maison d'édition et un auteur indépendant), 4
auteurs — dont deux sans compte — et 9 œuvres, dont 7 au catalogue public, une
`tenant_only` et une en brouillon, précisément pour vérifier que les règles de
visibilité tiennent. Les couvertures, les portraits et les PDF sont fabriqués à
l'exécution et déposés par le vrai pilote de stockage.

Deux refus la protègent : `NODE_ENV=production`, et toute suppression qu'un
historique de vente rendrait destructrice. Un stockage distant (`STORAGE_DRIVER=r2`)
ne l'arrête pas — c'est un choix de poste légitime — mais elle l'annonce : les
fichiers partent alors dans le bucket configuré, et ni `--reset` ni le pilote ne les
en retireront.

Elle ne crée **aucune commande, aucun paiement, aucune ligne de bibliothèque** : ces
lignes doivent naître du parcours d'achat réel, sinon elles ne prouvent rien.

Pour se connecter, un serveur SMTP joignable reste nécessaire — la connexion exige un
code à usage unique envoyé par e-mail, et cette commande ne contourne pas ce contrôle.
En local, un collecteur de courrier suffit :
`docker run -p 1025:1025 -p 8025:8025 axllent/mailpit`, avec `SMTP_HOST=127.0.0.1`,
`SMTP_PORT=1025` et des identifiants quelconques ; les codes arrivent sur
http://localhost:8025.

## Paiements

Le cœur de l'application ne connaît aucun prestataire : il ne manipule que
l'interface `PaymentDriver` (`api/src/modules/payments/payment-driver.ts`).
Ajouter un prestataire consiste à écrire une classe et à l'enregistrer dans
`PaymentsModule` — aucun autre fichier ne change.

Un prestataire n'est proposé au lecteur que s'il est **actif en base** *et* qu'un
pilote existe dans l'API. Aujourd'hui, seul le prestataire de simulation (`fake`)
remplit les deux conditions ; `chariow` reste inactif tant que son pilote n'est pas
écrit. Le prestataire retenu par défaut est le réglage `default_payment_provider`,
modifiable par un administrateur sans redéploiement.

### Notifications

```text
POST /webhooks/:providerCode        corps brut, ni cookie ni en-tête Origin
```

La séquence suit l'audit §33, dans cet ordre exact :

1. le pilote analyse le corps **brut** et vérifie la signature HMAC en temps
   constant, ainsi qu'une fenêtre d'horodatage de 5 minutes contre le rejeu ;
2. l'événement est enregistré dans `payment_events` **avant tout traitement**, même
   lorsque la signature est invalide — c'est la seule façon de diagnostiquer une
   attaque ou une panne du prestataire ;
3. l'idempotence vient de la contrainte unique `(payment_provider_id, event_id)`,
   jamais d'une vérification applicative : elle seule est atomique. Un conflit
   `P2002` est traité comme un succès et répond `200` ;
4. le montant notifié est comparé au montant attendu ; un écart est refusé ;
5. paiement, commande, accès du lecteur et événement changent dans **une seule
   transaction**, ou pas du tout.

### Remboursement

```text
POST /admin/orders/:id/refund       administrateur uniquement
```

Un remboursement n'est **pas** un changement de statut : il rend les fonds chez le
prestataire, puis retire au lecteur l'accès qu'il avait acquis. Les trois écritures
— paiement `refunded`, commande `refunded`, droits d'accès `revoked` — vont ensemble
ou pas du tout.

L'accès est **révoqué, jamais supprimé** : la commande et ses instantanés de prix
restent lisibles pour la comptabilité et le service client (règles n° 6 et 18). Pour
la même raison, `PATCH /admin/orders/:id/status` **refuse** le statut `refunded` —
l'accepter laisserait une commande remboursée sur le papier, paiement encore
confirmé et lecteur toujours servi.

Le remboursement exige que le prestataire le gère, à la fois dans son pilote
(`capabilities.supportsRefund`) et dans la base (`payment_providers.supports_refund`,
qu'un administrateur peut retirer sans redéploiement). Seul le remboursement
**intégral** est géré : un montant partiel change la répartition auteur, sujet de la
phase 10.

### Paiement simulé

En développement, le règlement se déclenche depuis la page de commande. La
simulation produit une **vraie notification signée** qui emprunte le chemin de
vérification habituel : rien n'est marqué comme payé par raccourci. L'endpoint
correspondant est refusé lorsque `NODE_ENV` vaut `production`, et n'accepte que le
pilote factice.

## Tests

```bash
# Backend
pnpm test                   # tests unitaires
pnpm test:e2e               # tests d'API (nécessite la base)

# Frontend
pnpm typecheck
```

Les tests s'écrivent avec le code, jamais après — en particulier pour les commissions
et les paiements, où ils doivent précéder l'implémentation.

### La suite e2e écrit réellement en base

`pnpm test:e2e` crée et supprime des comptes, des œuvres, des commandes et des
espaces. Elle a besoin d'une base **à jour et semée** — les rôles ne viennent
d'aucune migration, seul `prisma/seed.ts` les crée :

```bash
pnpm run db:deploy
pnpm run db:seed
TEST_DATABASE_URL="postgresql://…/gebook_test?schema=public" pnpm test:e2e
```

`TEST_DATABASE_URL` est le moyen de viser une base jetable sans toucher à son
`.env`. Sans elle, la suite utilise `DATABASE_URL` — donc la base de
développement — et le prévient par un avertissement nommant l'hôte visé.

Le reste de l'environnement est imposé par
[`test/support/test-env.ts`](api/test/support/test-env.ts), chargé avant
toute autre chose : `STORAGE_DRIVER=local`, aucun identifiant R2, aucun SMTP,
aucun ClamAV, aucun identifiant de prestataire de paiement. **La suite ne peut
donc rien envoyer vers un service externe**, quelle que soit la configuration
locale. Ce garde-fou n'est pas théorique : avant son existence, une exécution
des tests a écrit des fichiers dans le bucket Cloudflare R2 de production (voir
[`reports/software-engineering-audit.md`](reports/software-engineering-audit.md)
§0).

La suite est rejouable : elle peut tourner deux fois de suite sur la même base
sans échouer et sans laisser de résidu. C'est ce que garantit
[`test/support/reset-test-users.ts`](api/test/support/reset-test-users.ts),
qui supprime les dépendances en `ON DELETE RESTRICT` — acceptations de
conditions, commandes, reversements — avant les comptes eux-mêmes.

Les tests d'API tournent avec un délai de 30 s (`testTimeout` dans
`jest-e2e.config.cjs`) et non les 5 s par défaut de Jest : leur mise en place démarre
l'application puis inscrit plusieurs comptes, et argon2 est lent par conception.
Avec huit suites en parallèle, le délai par défaut échouait sans qu'aucun code ne
soit en cause.

## Qualité

Une fonctionnalité n'est terminée que lorsque ces quatre commandes passent :

```bash
pnpm lint
pnpm run lint:arch          # backend uniquement : cycles et frontières de couches
pnpm typecheck
pnpm test
pnpm build
```

La CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) exécute ces
vérifications sur les deux applications, plus les migrations, le seed, la suite
e2e, l'audit des dépendances et la construction puis l'analyse Trivy des deux
images. Elle tourne sur chaque pull request, sur chaque poussée vers `main` et
`develop`, sur les tags, et peut être déclenchée à la main.

`.gitlab-ci.yml` décrit le même pipeline mais **n'est exécuté par personne** :
le dépôt est sur GitHub. Il est conservé au cas où GitLab redeviendrait la forge
(rapport d'audit 2026-12-08, D-12).

### Si `pnpm build` du frontend échoue sous Windows

Sur certains postes Windows, `pnpm build` du frontend échoue de façon
reproductible, sur une erreur interne de Turbopack qui ne désigne aucun code du
projet :

```text
FATAL: An unexpected Turbopack error occurred
  [project]/app/globals.css [app-client] (css)
  node process exited before we could connect to it with exit code: 0
```

**Ce n'est pas une régression du projet, et rien n'est à corriger dans le code** :
le même build réussit sous Linux. Vérifiez-le par l'image, qui est de toute façon
ce qui sera déployé :

```bash
# Le contexte est la RACINE du dépôt, pas le dossier de l'application :
# depuis l'extraction de `packages/shared`, le verrou de dépendances et une
# partie du code vivent au-dessus de `web/` et `admin/`.
docker build -f web/Dockerfile .
docker build -f admin/Dockerfile .
```

La CI construit les trois images à chaque poussée : une vraie régression de build
y apparaîtra. Si vous tenez au build local, les pistes utiles sont, dans cet
ordre : vider `.next/`, essayer `next build --webpack` pour contourner
Turbopack, et vérifier qu'aucun antivirus ne verrouille le dossier — le dépôt
connaît déjà des `ERR_PNPM_EPERM` intermittents sous Windows, même famille de
cause (audit 2026-12-08, D-09).

### Vulnérabilités de dépendances

Le job CI `audit` (une exécution par application) bloque le pipeline dès
qu'un avis `high` ou `critical` touche une dépendance **de production** :

```bash
pnpm audit --prod --audit-level high   # dans api/, web/ puis admin/
```

Les trois applications sortent aujourd'hui à zéro avis. `--prod` est délibéré :
l'outillage de développement accumule des avis sans effet sur les images
déployées, et les inclure rendrait le garde-fou inutilisable.

Quand un correctif n'existe que dans une dépendance **transitive** épinglée par
un parent, il est forcé par `pnpm.overrides` dans le `package.json` concerné.
Ces entrées ne sont pas décoratives — chacune ferme un avis précis, et toutes
restent dans le même numéro de version majeur que l'épinglage du parent :

| Paquet | Forcé à | Pourquoi |
|---|---|---|
| `proxy-addr` | `^2.0.8` | **Critique** : usurpation d'IP. `request.ip` porte le throttle et la journalisation (voir `main.ts`, `trust proxy`). Épinglé par `express`. |
| `body-parser` | `^2.4.0` | Déni de service sur un corps de requête forgé. Épinglé par `express`. |
| `multer` | `^2.3.0` | Trois dénis de service sur le chemin des téléversements. `@nestjs/platform-express` l'épingle à `2.2.0`. |
| `effect` | `^3.22.1` | ReDoS. `@prisma/config` l'épingle à `3.20.0` ; utilisé au chargement de `prisma.config.ts`. |
| `fast-uri` | `^3.1.6` | SSRF et confusion d'hôte, via `ajv`. |
| `source-map-js` | `^1.2.4` | Déni de service, via `postcss`. |
| `cross-spawn` | `^7.1.0` | **Critique** : injection de commande sous Windows sur fichiers batch, via `@prisma/client` → `prisma` → `@prisma/dev` et `argon2` → `cross-env`. |

À supprimer dès que le parent publie une version qui embarque déjà le
correctif : un override oublié masque les mises à jour suivantes du parent.

## Commissions et revenus auteurs

```text
GET    /authors/me/revenue          revenus cumulés de l'auteur connecté
GET    /authors/me/sales            détail de ses ventes
GET    /admin/commission-rules      administration des règles
POST   /admin/commission-rules
PATCH  /admin/commission-rules/:id
DELETE /admin/commission-rules/:id
GET    /admin/statistics            chiffres du tableau de bord, comptés en base
```

### La formule

Elle n'était écrite nulle part dans le projet d'origine — c'est le manque que
l'audit qualifie de risque critique R-03. Elle vit désormais en tête de
[`commission.ts`](api/src/modules/commissions/commission.ts), en fonctions
pures sans accès à la base, et chaque montant des tests est calculé à la main
depuis cette formule.

Pour une ligne de commande :

```text
montantBrut      = order_items.line_total            instantané figé (règle 6)
fraisPrestataire = part de la ligne, au prorata de son montant
netApresFrais    = montantBrut − fraisPrestataire

base             = gross_amount → montantBrut
                   after_provider_fee → netApresFrais       (règle 16)

commission       = pourcentage : base × valeur / 100
                   fixe        : valeur × quantité
commission       = min(commission, netApresFrais)           plafond
partAuteur       = netApresFrais − commission
```

Trois décisions explicites : la **commission fixe est prélevée par exemplaire**,
elle est **plafonnée au net** — sans quoi la part auteur deviendrait négative, ce
que la contrainte `CHECK` refuse — et **sans règle applicable, rien n'est
prélevé**. Les frais du prestataire, facturés une fois pour la commande entière,
sont répartis au prorata des lignes ; la dernière absorbe l'écart d'arrondi, pour
que la somme des parts égale exactement les frais facturés.

Une règle propre à un auteur l'emporte sur la règle générale ; à portée égale, la
plus récemment entrée en vigueur s'applique.

### Les montants sont figés

Le figeage a lieu **dans la transaction du paiement** : une vente confirmée sans
répartition serait une erreur comptable. `sale_distributions` stocke les montants
calculés, jamais une référence à recalculer — changer une règle ne touche donc
aucune vente passée (règle 13), et supprimer la règle laisse les montants intacts
grâce au `ON DELETE SET NULL` (règle 14). L'unicité de `order_item_id` interdit
une seconde répartition sur la même ligne (règle 15).

L'interface d'administration le dit explicitement, parce que c'est le point sur
lequel un administrateur peut se tromper : croire qu'il corrige le passé.

## Bibliothèque et téléchargement

```text
GET /library                             bibliothèque du lecteur connecté
GET /library/:id/download                ouvrage acheté, après contrôles
GET /works/:slug/formats/:id/sample      extrait gratuit, public
```

Le droit d'accès vient de `reader_library` et **de nulle part ailleurs** : la
requête de téléchargement ne joint jamais `orders` (règle n° 17). Un remboursement
révoque l'accès sans toucher à l'historique de commande, et le refus est immédiat.

Chaque téléchargement traverse la séquence de l'audit §34 : propriété du lecteur,
statut d'accès, date d'expiration, quota `download_limit` (`0` = illimité), puis
journalisation dans `downloads` avant diffusion. L'empreinte `sha256` enregistrée au
téléversement est recalculée à l'envoi : un fichier corrompu sur le disque est
signalé plutôt que livré.

Le fichier part en `Content-Disposition: attachment` avec `Cache-Control:
private, no-store`, sous un nom dérivé du titre — jamais le nom aléatoire du disque.

**Aucun fichier privé n'est joignable par URL.** `storage/private` n'est raccordé à
aucune route statique : seul `storage/public` (couvertures, photos d'auteur) l'est.
Vérifié sur un serveur réellement démarré, `/public/<couverture>` répond 200 tandis
que tout chemin vers `storage/private` répond 404, y compris avec remontée de
dossier encodée.

Les extraits (`sample`) suivent le même chemin contrôlé, sans contrôle de propriété
mais derrière une limitation par adresse IP. Ils se téléversent par la route
d'administration existante, avec le champ `fileType=sample`.

Côté frontend, `/bibliotheque` liste les ouvrages du lecteur et le téléchargement
passe par `app/api/library/[id]/download`. Ce relais ne décide rien — ni propriété,
ni quota, ni statut : il transmet la session, parce qu'un lien pointant directement
vers l'API ne porterait pas le cookie `httpOnly` posé sur l'origine du frontend. Un
refus de l'API ramène le lecteur sur sa bibliothèque, qui affiche le motif à jour
plutôt qu'une réponse JSON brute.

## Conventions

- **Anglais technique, français utilisateur.** Classes, méthodes, tables et colonnes
  en anglais ; URL, libellés, messages d'erreur et documentation en français. Cette
  règle vient de la version PHP, où elle était appliquée sans exception.
- **URL publiques en français** (`/livres/{slug}`), **API en anglais** (`/works/:slug`).
- Les commentaires expliquent le **pourquoi**, jamais le **quoi** : le typage
  TypeScript se charge du reste.
- Pas de couche `repositories/` au-dessus de Prisma, pas de module par table.

## Sécurité — règles non négociables

- `passwordHash` et `storagePath` n'apparaissent dans **aucun** DTO de réponse ;
- aucune trace d'exception ne sort dans une réponse HTTP ;
- les fichiers privés des œuvres ne sont jamais placés dans `web/public/` ni
  servis par une URL statique ;
- le droit d'accès à un livre vient de `reader_library`, jamais de `orders` ;
- les webhooks de paiement sont vérifiés, enregistrés avant traitement, et rendus
  idempotents par la contrainte unique de la base ;
- aucune session n'est créée avant la validation du second facteur : la connexion
  d'un compte protégé passe par une étape intermédiaire à usage unique qui expire
  en cinq minutes ;
- la double authentification est **obligatoire** pour le rôle `admin` : tant
  qu'elle n'est pas active, `RolesGuard` refuse l'administration et le frontend
  redirige vers `/admin/securite` ;
- les secrets TOTP sont chiffrés avec une clé hors base, les codes de récupération
  ne sont stockés que hachés, et ni les uns ni les autres n'apparaissent dans une
  réponse après leur remise initiale ;
- un code TOTP déjà accepté ne l'est jamais deux fois (compteur d'intervalle
  conservé), et chaque code de récupération ne sert qu'une fois ;
- un changement de paramètre de sécurité révoque les autres sessions du compte.

### Réinitialiser la double authentification d'un compte

Un administrateur qui a perdu son téléphone **et** ses codes de récupération ne
peut plus se connecter : par construction, aucun parcours en libre-service ne
permet de contourner le second facteur. La sortie est une commande, exécutée sur
le serveur par quelqu'un qui y a déjà accès :

```bash
# Depuis api/, en développement
pnpm 2fa:reset -- auteur@example.com --raison "Téléphone perdu, ticket #412"

# En production, depuis l'image construite (ts-node n'y est pas installé)
node -r ./scripts/register-dist-paths.cjs \
  dist/commands/two-factor-reset.js \
  auteur@example.com --raison "Téléphone perdu, ticket #412"
```

Elle efface le secret TOTP et les codes de récupération, **révoque toutes les
sessions du compte** et consigne l'opération dans `activity_logs` sous l'action
`auth.2fa.admin_reset`, la raison fournie servant de trace. Le compte retombe
alors sur l'OTP e-mail et devra réactiver la 2FA — immédiatement, s'il s'agit
d'un administrateur, puisque l'administration lui reste fermée entre-temps.

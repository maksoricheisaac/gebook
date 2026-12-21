# Déploiement — production et staging

Deux piles Docker Compose distinctes, chacune autonome.

## Production — Dokploy

Fichier : `docker-compose.yml`, à la racine.

Dokploy place Traefik devant les conteneurs et termine TLS lui-même (Let's
Encrypt). Les domaines et secrets se renseignent dans l'onglet « Environment »
de l'application Dokploy — voir `.env.docker.example` pour la liste complète,
commentée.

Avant tout déploiement, vérifier que Compose interpole correctement les
variables (repère une variable manquante ou mal orthographiée avant qu'elle
ne casse un déploiement réel) :

```sh
docker compose -f docker-compose.yml config
```

`docker-compose.local.yml` (surcouche) sert uniquement à vérifier que les
quatre images se construisent et démarrent — jamais à s'y connecter, voir son
en-tête.

Le back-office est un service à part entière (`admin`, sur `ADMIN_DOMAIN`) et
non une route du site public. Son déploiement exige une seconde origine dans
`CORS_ORIGINS` et un redémarrage du `backend` — cette variable est lue au
démarrage. Voir [`ADMIN_SEPARATION.md`](ADMIN_SEPARATION.md), section
« Déploiement ».

## Staging — serveur classique (hors Dokploy)

Fichier : `docker-compose.staging.yml`, à la racine. Autonome (pas une
surcouche de `docker-compose.yml`) : il inclut son propre reverse proxy
(Caddy, TLS automatique via Let's Encrypt), pour un serveur qui n'a pas
Dokploy/Traefik devant lui.

1. Pointer deux sous-domaines (A) vers ce serveur : un pour le frontend, un
   pour l'API (voir `STAGING_FRONTEND_DOMAIN`/`STAGING_BACKEND_DOMAIN`).
2. Copier `.env.staging.example` vers `.env`, à côté de
   `docker-compose.staging.yml`, et le compléter (domaines, secrets, adresse
   e-mail du compte Let's Encrypt, identifiants Cloudflare R2/Turnstile —
   voir les commentaires du fichier).
3. Vérifier la configuration avant de démarrer :
   ```sh
   docker compose -f docker-compose.staging.yml config
   ```
4. Démarrer :
   ```sh
   docker compose -f docker-compose.staging.yml up -d --build
   ```

Différences volontaires avec la prod, toutes documentées dans
`docker-compose.staging.yml` :
- Reverse proxy Caddy plutôt que Traefik/Dokploy (`docker/caddy/Caddyfile`).
- `PAYMENT_ENV` forcé à `sandbox`, quelle que soit la configuration fournie —
  le staging ne doit jamais pouvoir encaisser un paiement réel.
- Nom de projet (`gebook-staging`) et volumes distincts de la prod : les deux
  piles peuvent coexister sur la même machine sans collision.
- `RUN_SEED=true` par défaut, comme en prod : le seed ne pose que des données
  de référence et ne réécrit aucune colonne administrable.

`NODE_ENV=production` reste actif des deux côtés (backend et frontend), comme
en prod : c'est ce qui fait que le staging reproduit fidèlement le
comportement de sécurité réel (cookie de session `__Host-…`, qui exige HTTPS
— d'où le reverse proxy Caddy plutôt que de simples ports publiés en clair).

## Commun aux deux piles

- Le rôle PostgreSQL applicatif (`docker/postgres/init/01-app-role.sh`,
  partagé par les deux fichiers) est la condition dont dépend toute
  l'isolation multi-tenant (RLS) — ne jamais le contourner ni connecter l'API
  avec le rôle superuser.
- Stockage des fichiers : Cloudflare R2 par défaut sur les deux piles
  (`STORAGE_DRIVER=r2`) — voir `docs/STORAGE_R2_SETUP.md`.
- CAPTCHA (Cloudflare Turnstile) : obligatoire sur les deux piles, le
  démarrage du backend refuse la clé de test publique de Cloudflare dès que
  `NODE_ENV=production`.

## Sauvegardes, restauration et migrations

### Sauvegarde PostgreSQL (`database-data`)

Réaliser un dump logique compressé avant toute migration majeure et selon une
cadence quotidienne automatisée sur le serveur :

```sh
docker compose -f docker-compose.yml exec -T database \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner \
  > "gebook-$(date +%Y%m%d-%H%M%S).dump"
```

Restauration sur une base vierge (en récréant d'abord le rôle applicatif via
`01-app-role.sh`) :

```sh
docker compose -f docker-compose.yml exec -T database \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner \
  < gebook-YYYYMMDD-HHMMSS.dump
```

### Sauvegarde du stockage fichiers (`backend-storage` / Cloudflare R2)

- **Avec Cloudflare R2 (`STORAGE_DRIVER=r2`, défaut en production)** : activer le
  versioning du bucket et une réplication/export périodique (via `rclone` ou
  export S3 compatible).
- **Avec stockage local (`backend-storage`, dev/fallback)** : archiver le volume
  Docker monté sur `/app/storage` (`tar czf storage-backup.tgz ...`) en même
  temps que le dump PostgreSQL pour conserver la cohérence fichiers ↔ métadonnées.

### Migrations rétro-compatibles (Expand / Contract)

Les conteneurs de migration (`migrator`) s'exécutent avant le redémarrage de
l'API. Pour éviter toute coupure ou erreur sur l'instance en cours :

1. **Expand** : ajouter les nouvelles colonnes comme nullable (ou avec valeur par
   défaut) et les nouveaux index en amont du code qui les exige.
2. **Déploiement applicatif** : déployer le code lisant/écrivant les deux formes
   si nécessaire et exécuter le backfill éventuel.
3. **Contract** : ne supprimer d'anciennes colonnes ou contraintes qu'une fois
   l'ancien code intégralement retiré de production.

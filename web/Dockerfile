# Contexte de build : la RACINE du dépôt, pas ce dossier.
#
# Depuis l'extraction de `packages/shared`, cette application est un paquet
# d'un workspace pnpm : son verrou de dépendances et une partie de son code
# vivent au-dessus d'elle. Un contexte limité à `web/` ne pourrait ni installer
# ni compiler. Voir le service `web` de `docker-compose.yml`.
FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

# ---------------------------------------------------------------------------
# Dépendances
#
# Seuls les manifestes sont copiés d'abord : tant qu'aucun d'eux ne change,
# Docker réutilise la couche d'installation, même quand le code change.
#
# `--filter web...` (avec les trois points) installe cette application ET ses
# dépendances de workspace, mais pas le back-office : les deux images restent
# distinctes, comme avant l'extraction.
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY web/package.json ./web/
RUN pnpm install --frozen-lockfile --filter web...

# ---------------------------------------------------------------------------
# Compilation (output: "standalone")
# ---------------------------------------------------------------------------
FROM deps AS build
# L'API n'est jamais appelée depuis le navigateur : tout passe par les relais
# `app/api/*`, qui tournent côté serveur Next.js. Le nom de service Docker
# `api` est donc une valeur valable — il n'a pas à être résolvable
# publiquement.
ARG NEXT_PUBLIC_API_URL=http://api:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Clé SITE Turnstile (publique par nature) : repli sur la clé de test
# Cloudflare si non fournie, pour qu'une image construite sans ce build-arg
# reste utilisable (widget affiché, toujours accepté, jamais lié à un compte
# réel) plutôt que de casser silencieusement l'inscription/la connexion.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000000000000000AA
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
# Origine publique du site lui-même : `metadataBase`, `robots.txt`,
# `sitemap.xml` et les images Open Graph écrivent des adresses absolues à
# partir d'elle. Le repli vaut pour un build local ; en production,
# `docker-compose.yml` la dérive de `FRONTEND_DOMAIN`. Sans elle, le site
# publierait un plan de site pointant sur localhost.
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
# Origine publique du back-office, désormais servi par une autre application
# sur un autre domaine : elle alimente les liens « Administration » et « Mon
# espace éditeur » du site public. Le repli vaut pour un build local ; en
# production, `docker-compose.yml` la dérive de `ADMIN_DOMAIN`.
ARG NEXT_PUBLIC_ADMIN_URL=http://localhost:3002
ENV NEXT_PUBLIC_ADMIN_URL=$NEXT_PUBLIC_ADMIN_URL
ENV NEXT_TELEMETRY_DISABLED=1
COPY packages/shared ./packages/shared
COPY web ./web
RUN pnpm --filter web run build

# ---------------------------------------------------------------------------
# Image d'exécution autonome (sans node_modules complet)
#
# `outputFileTracingRoot` étant la racine du workspace (voir
# `web/next.config.ts`), l'arborescence autonome en reproduit la forme :
# `web/server.js` et `web/.next/`, à côté du `node_modules` et du
# `packages/shared` tracés. D'où le `web/` dans les chemins ci-dessous et dans
# la commande de démarrage.
# ---------------------------------------------------------------------------
FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=node:node /app/web/.next/standalone ./
COPY --from=build --chown=node:node /app/web/.next/static ./web/.next/static
COPY --from=build /app/web/public ./web/public

USER node

EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=25s --retries=5 \
  CMD curl -fsS http://127.0.0.1:3000/ || exit 1

CMD ["node", "web/server.js"]

# Contexte de build : la RACINE du dépôt, pas ce dossier.
#
# Depuis l'extraction de `packages/shared`, ce back-office est un paquet d'un
# workspace pnpm : son verrou de dépendances et une partie de son code vivent
# au-dessus de lui. Un contexte limité à `admin/` ne pourrait ni installer ni
# compiler. Voir le service `admin` de `docker-compose.yml`.
FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

# ---------------------------------------------------------------------------
# Dépendances
#
# `--filter admin...` (avec les trois points) installe ce back-office ET ses
# dépendances de workspace, mais pas le site public : les deux images restent
# distinctes, comme avant l'extraction.
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY admin/package.json ./admin/
RUN pnpm install --frozen-lockfile --filter admin...

# ---------------------------------------------------------------------------
# Compilation (output: "standalone")
# ---------------------------------------------------------------------------
FROM deps AS build
# Le navigateur n'appelle jamais l'API directement : tout passe par les relais
# `app/api/*`, exécutés côté serveur Next.js. Le nom de service Docker `api`
# est donc une valeur valable — il n'a pas à être résolvable publiquement, et
# le trafic reste sur le réseau interne au lieu de ressortir par Traefik.
ARG NEXT_PUBLIC_API_URL=http://api:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Clé SITE Turnstile (publique par nature) : repli sur la clé de test
# Cloudflare si non fournie, pour qu'une image construite sans ce build-arg
# reste utilisable plutôt que de casser silencieusement la connexion.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000000000000000AA
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY

# Origine publique du site : les espaces éditeur et auteur y renvoient depuis
# chaque écran. Repli de développement, remplacé au build par docker-compose.
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_TELEMETRY_DISABLED=1
COPY packages/shared ./packages/shared
COPY admin ./admin
RUN pnpm --filter admin run build

# ---------------------------------------------------------------------------
# Image d'exécution autonome (sans node_modules complet)
#
# `outputFileTracingRoot` étant la racine du workspace (voir
# `admin/next.config.ts`), l'arborescence autonome en reproduit la forme :
# `admin/server.js` et `admin/.next/`, à côté du `node_modules` et du
# `packages/shared` tracés. D'où le `admin/` dans les chemins ci-dessous et
# dans la commande de démarrage.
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

COPY --from=build --chown=node:node /app/admin/.next/standalone ./
COPY --from=build --chown=node:node /app/admin/.next/static ./admin/.next/static
COPY --from=build /app/admin/public ./admin/public

USER node

EXPOSE 3000
# `/connexion` plutôt que `/` : la racine du back-office redirige vers la
# connexion (307) puis exige une session. `/connexion` répond 200 sans session
# et sans toucher l'API — c'est donc le seul point qui teste vraiment « ce
# conteneur sert des pages », et non « l'API est joignable ».
HEALTHCHECK --interval=10s --timeout=3s --start-period=25s --retries=5 \
  CMD curl -fsS http://127.0.0.1:3000/connexion || exit 1

CMD ["node", "admin/server.js"]

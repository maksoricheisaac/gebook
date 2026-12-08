FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

# ---------------------------------------------------------------------------
# Dépendances complètes
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ---------------------------------------------------------------------------
# Compilation (output: "standalone")
# ---------------------------------------------------------------------------
FROM deps AS build
# L'API n'est jamais appelée depuis le navigateur : tout passe par les relais
# `app/api/*`, qui tournent côté serveur Next.js. Le nom de service Docker
# `backend` est donc une valeur valable — il n'a pas à être résolvable
# publiquement.
ARG NEXT_PUBLIC_API_URL=http://backend:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Clé SITE Turnstile (publique par nature) : repli sur la clé de test
# Cloudflare si non fournie, pour qu'une image construite sans ce build-arg
# reste utilisable (widget affiché, toujours accepté, jamais lié à un compte
# réel) plutôt que de casser silencieusement l'inscription/la connexion.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000000000000000AA
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN pnpm run build

# ---------------------------------------------------------------------------
# Image d'exécution autonome (sans node_modules complet)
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

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build /app/public ./public

USER node

EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=25s --retries=5 \
  CMD curl -fsS http://127.0.0.1:3000/ || exit 1

CMD ["node", "server.js"]

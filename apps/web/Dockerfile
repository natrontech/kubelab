# Web app. Build from the repository root: docker build -f apps/web/Dockerfile .
FROM node:26-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS base
RUN npm install -g pnpm@12.14.0
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/

FROM base AS build
RUN pnpm install --frozen-lockfile --filter web
COPY apps/web apps/web
# /changelog and "What's new" render them; the build inlines them.
COPY CHANGELOG.md HIGHLIGHTS.yaml ./
# The build runs the server once to analyse routes. It needs values that
# parse; none of them end up in the output. ORIGIN must be https: the MCP
# plugin refuses a plain-http resource URL that is not localhost.
RUN cd apps/web && DATABASE_URL=postgres://build/build ORIGIN=https://build BETTER_AUTH_SECRET=build NEWSLETTER_SECRET=build-placeholder-not-a-secret-000 \
    LAB_INTERNAL_TOKEN=build LAB_TERMINAL_SECRET=build pnpm build

FROM base AS deps
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter web

FROM node:26-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389
# Debian security fixes reach us before the next node image does. The server
# runs on node alone, so npm and the CVEs in its bundled packages go.
# VERSION (set by release builds) makes each release rerun the upgrade instead
# of reusing a cached layer.
ARG VERSION
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y && rm -rf /var/lib/apt/lists/* \
    /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
# 1100K: the lab file editor saves files of up to 1 MB as the raw request body.
ENV NODE_ENV=production PORT=3000 CONTENT_DIR=/app/content BODY_SIZE_LIMIT=1100K
WORKDIR /app/apps/web
COPY --from=deps /src/node_modules /app/node_modules
COPY --from=deps /src/apps/web/node_modules ./node_modules
COPY --from=build /src/apps/web/build ./build
COPY apps/web/package.json ./
COPY apps/web/drizzle ./drizzle
COPY apps/web/scripts/migrate.ts ./scripts/
COPY content /app/content
USER node
EXPOSE 3000
# Migrations: run `node scripts/migrate.ts` as an init container.
CMD ["node", "build"]

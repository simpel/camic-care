# syntax=docker/dockerfile:1
# Two images: `server` runs the API, the MCP service and the migrations, `site` serves camic.app.
# See docs/deployment.md.

FROM node:24-bookworm-slim AS base
# Prisma's migration engine links against OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS packages
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=1
RUN npm install -g pnpm@10.34.5
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm fetch
COPY . .

FROM packages AS build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --prod --frozen-lockfile --offline --filter '!@camic/site'

# Node runs the TypeScript as it is, so there is nothing to compile.
FROM base AS server
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build --chown=node:node /repo ./
USER node
CMD ["node", "apps/api/src/server.ts"]

# The scripts are the other packages' own, such as Prisma's, and the site uses only their types.
FROM packages AS build-site
ENV NEXT_TELEMETRY_DISABLED=1
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --offline --ignore-scripts --filter @camic/site
RUN pnpm --filter @camic/site build

FROM node:24-bookworm-slim AS site
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /repo
COPY --from=build-site --chown=node:node /repo/apps/site/.next/standalone ./
COPY --from=build-site --chown=node:node /repo/apps/site/.next/static ./apps/site/.next/static
COPY --from=build-site --chown=node:node /repo/apps/site/public ./apps/site/public
USER node
CMD ["node", "apps/site/server.js"]

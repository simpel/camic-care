# syntax=docker/dockerfile:1
# Two images: `server` runs the API, the MCP service and the migrations, `site` serves camic.app.
# See docs/deployment.md.

FROM node:24-bookworm-slim AS base
# Prisma's migration engine links against OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=1
RUN npm install -g pnpm@10.34.5
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm fetch --prod
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --prod --frozen-lockfile --offline

# Node runs the TypeScript as it is, so there is nothing to compile.
FROM base AS server
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build --chown=node:node /repo ./
USER node
CMD ["node", "apps/api/src/server.ts"]

FROM nginxinc/nginx-unprivileged:1.29-alpine AS site
COPY apps/site/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY apps/site/public /usr/share/nginx/html

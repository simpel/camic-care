# syntax=docker/dockerfile:1
# Production image for apps/web. See docs/deployment-coolify.md.

FROM node:24-bookworm-slim AS base
# Prisma's schema engine links against OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=1
RUN npm install -g pnpm@10.34.5
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm fetch
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --offline
RUN pnpm --filter @repo/db db:generate

# NEXT_PUBLIC_* is inlined into the bundle, server code included, so it has to
# be right at build time. Setting it only at runtime does nothing.
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_APP_NAME
ARG NEXT_PUBLIC_SENTRY_DSN
RUN test -n "$NEXT_PUBLIC_APP_URL" || { echo "NEXT_PUBLIC_APP_URL must be set as a build-time variable"; exit 1; }
# Calls next directly: the turbo/package `build` scripts also migrate and seed
# whatever database is configured, which must not happen while building an image.
RUN --mount=type=secret,id=SENTRY_AUTH_TOKEN,env=SENTRY_AUTH_TOKEN \
  pnpm --filter web exec next build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm --filter @repo/db deploy --prod --legacy /migrate

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
COPY --from=build --chown=node:node /repo/apps/web/vercel.json ./apps/web/vercel.json
COPY --from=build --chown=node:node /repo/apps/web/scripts ./apps/web/scripts
COPY --from=build --chown=node:node /migrate /migrate
# Generated client, for running packages/db/scripts by hand (gitignored, so
# `pnpm deploy` leaves it out).
COPY --from=build --chown=node:node /repo/packages/db/generated /migrate/generated
COPY docker-entrypoint.sh /usr/local/bin/
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=5 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "apps/web/server.js"]

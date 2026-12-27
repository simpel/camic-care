# Self-hosting on Coolify

One container built from the root `Dockerfile`, plus Postgres 17 with pgvector. GitHub Actions builds the image on every push to `main` (`.github/workflows/release.yml`), pushes it to GHCR tagged with the git SHA, and has Coolify pull and run it. The server never builds: a build leaves gigabytes of cache on its 20 GB disk. Builds no longer migrate any database, so don't release this code to the Vercel site: it would run against an old schema.

Create everything below by hand the first time. After that, the application settings, the scheduled task and the names of the environment variables are managed from the private repo [`simpel/infra`](https://github.com/simpel/infra), in `coolify/apps/camic-health.mjs`. Change them there: its next `apply` undoes changes made in Coolify. A new or renamed environment variable needs its name added there too.

## Database

- New PostgreSQL resource with image `pgvector/pgvector:pg17`. The plain `postgres` image fails on the `vector` migration.
- Turn on scheduled backups to S3 and test a restore before cutover.
- Don't expose it publicly; the app reaches it over Coolify's internal network.

## Application

| Setting | Value |
| --- | --- |
| Build pack | Docker Image |
| Image | `ghcr.io/simpel/camic-health` (the tag is set by each release) |
| Port | `3000` |
| Health check | `/api/health` (the image also has its own `HEALTHCHECK`) |
| Pre-deployment command | none |

The container applies pending migrations before it starts serving. Don't move that to Coolify's pre-deployment command: it runs in the old container, which has the old migrations.

## Environment variables

Build-time values live in GitHub, not Coolify: **Settings → Secrets and variables → Actions**.

- Variables: `NEXT_PUBLIC_APP_URL` (public origin, no trailing slash; required, the build fails without it, and the release's health gate checks `<it>/api/health`), `NEXT_PUBLIC_APP_NAME` and `NEXT_PUBLIC_SENTRY_DSN` (optional). Changing one needs a new release.
- Secret: `SENTRY_AUTH_TOKEN` (optional, for source maps).

Deploy secrets, same as bibi and the_game, in the `production` environment:

- `DEPLOY_HOST` (server IP), `DEPLOY_SSH_KEY` and `DEPLOY_SSH_KNOWN_HOSTS` (the `deploy` user, which may only open the tunnel to Coolify)
- `COOLIFY_TOKEN` (API token with `read`, `write` and `deploy`) and `COOLIFY_APP_UUID` (from the app's URL in Coolify)

Until `DEPLOY_HOST` is set, a release builds and pushes the image and skips the deploy. To roll back, run the Release workflow by hand with an earlier SHA.

The server pulls from GHCR, so it needs to be logged in once if the package is private: `docker login ghcr.io` as root on the server, with a token that can read packages.

Runtime only:

- `DATABASE_URL`: internal URL of the database above.
- `BETTER_AUTH_SECRET`: same value as on Vercel, or everyone is signed out.
- `BETTER_AUTH_URL`: same as `NEXT_PUBLIC_APP_URL`.
- `REPORT_UNSUBSCRIBE_SECRET`: same value as on Vercel, or links in sent emails break.
- `CRON_SECRET`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `RESEND_API_KEY`, `EMAIL_FROM_NAME`, `EMAIL_FROM_ADDRESS`
- `AI_GATEWAY_API_KEY`: required here. Vercel's automatic OIDC login doesn't exist elsewhere.
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`: from Stripe directly, not Vercel's integration.
- `SENTRY_DSN`, `AUTH_TRUSTED_ORIGINS`, `MCP_SESSION_IDLE_MINUTES`, `EVAL_USER_ID`: optional.

Don't set `VERCEL`, `VERCEL_ENV` or `VERCEL_URL`. A non-production `VERCEL_ENV` enables the dev user switcher, which signs anyone in as any seeded user.

## Cron jobs

Add one scheduled task:

| Setting | Value |
| --- | --- |
| Name | `crons` (`simpel/infra` looks for this name; another one gets you a second task) |
| Command | `node apps/web/scripts/run-crons.mjs` |
| Frequency | `*/5 * * * *` |
| Timeout | `900` |

It runs whatever `apps/web/vercel.json` has due in that 5-minute slot, in UTC. To run one by hand: `node apps/web/scripts/run-crons.mjs /api/cron/reports`.

## Cutover

1. Deploy on a temporary domain against a restored copy of production, with a new `CRON_SECRET` and **no scheduled task yet**. Otherwise real users get emails from the copy.
2. Check sign-in, chat, checkout in Stripe test mode, and an MCP client.
3. In Stripe, add a webhook endpoint for `https://<domain>/api/stripe/webhook` with the same events as the current one. Put its secret in `STRIPE_WEBHOOK_SECRET`.
4. Lower the DNS TTL.
5. Remove `CRON_SECRET` on Vercel and redeploy there. Its crons now get 401, so nothing runs twice.
6. Stop writes to the old site, then copy the data into an **empty** database, using a `pg_dump` at least as new as the old server:

   ```sh
   pg_dump --format=custom --no-owner --no-acl "$OLD_DATABASE_URL" > camic.dump
   pg_restore --no-owner --no-acl --exit-on-error -d "$NEW_DATABASE_URL" camic.dump
   ```

7. Deploy, then move the hero images from Vercel Blob into Postgres. From the app's terminal in Coolify:

   ```sh
   cd /migrate && node_modules/.bin/tsx scripts/import-blob-images.ts
   ```

   It needs Blob to still be reachable. If it isn't, regenerate the failed ones on `/admin/images`.
8. Set `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_URL` to the real domain, redeploy, and point DNS at the server.
9. Set `enabled: true` on the scheduled task in `simpel/infra` (`coolify/apps/camic-health.mjs`) and run `apply`, then disable the old Stripe webhook endpoint. Delete the old database once a backup of the new one has been restored successfully.

To roll back before new data has been written, point DNS back at Vercel and restore its `CRON_SECRET`.

## Still on Vercel afterwards

AI Gateway: all model calls go through it, so the Vercel account has to stay in good standing.

Vercel Analytics and Speed Insights only load on Vercel, so there are no page-view stats after cutover. If you turn on Coolify's PR previews, give them their own `DATABASE_URL`: every container migrates the database it is given.

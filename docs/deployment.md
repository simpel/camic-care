# Deployment

One Coolify Docker Compose resource runs `docker-compose.prod.yml`: `api`, `mcp`, `site`, `db`, `backup`, and `migrate`, which runs once per deploy before the services start. Merging the release PR builds two images, pushes them to GHCR tagged with the git SHA, and has Coolify run them (`.github/workflows/release.yml`). The server never builds.

## Coolify

Make a **new** resource. The old one's volume, `camic-db`, holds Camic Health's data, and the new migration must never run on it.

| Service | Domain |
| --- | --- |
| `site` | `https://camic.app:3000` |
| `api` | `https://api.camic.app:3000` |
| `mcp` | `https://mcp.camic.app:3000` |

The number is the container's port, as Coolify wants it. Use test addresses until the switch.

Variables. Names also have to be added in [`simpel/infra`](https://github.com/simpel/infra), or its next `apply` removes them.

- `SITE_URL`, `API_URL`: public addresses without a trailing slash
- `MCP_URL`: public address ending in `/mcp`, such as `https://mcp.camic.app/mcp`
- `POSTGRES_PASSWORD`: hex, since it goes in a URL
- `BETTER_AUTH_SECRET`: `openssl rand -base64 32`
- `RESEND_API_KEY`, and `EMAIL_FROM` if it isn't `Camic Care <notifications@mail.camic.app>`
- `OPENAI_API_KEY`
- `ADMIN_EMAILS`: comma-separated accounts that may use `https://camic.app/admin`, and who get an email when the AI's look for danger keeps failing. Empty means nobody
- `INVITE_URL`: where an invitation from the waiting list leads, such as a TestFlight link. Nobody can be invited until it is set
- `THIRD_PARTY_EMAILS`: comma-separated accounts that may connect a client such as Claude. Empty means nobody
- `BACKUP_S3_*`: the team's shared values
- `SENTRY_DSN`: optional
- `IMAGE_TAG`: set by each release

## GitHub

- Variable `HEALTH_URLS`: `https://camic.app https://api.camic.app/health https://mcp.camic.app/health`
- Environment `production`: `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DEPLOY_SSH_KNOWN_HOSTS`, `COOLIFY_TOKEN`, and `COOLIFY_APP_UUID`, which has to be the **new** resource
- The server pulls without signing in, so make the packages `camic-care` and `camic-care-site` public, or sign in once on the server

## Statistics

The site's id in Umami (`stats.joelsanden.se`) is in `apps/site/lib/stats.ts`. Recordings are set up in Umami, under the website's **Replays & Heatmaps**. Keep **Mask Level** at `moderate` or `strict`: the privacy page says that what people type is never recorded. Umami doesn't delete old recordings by itself when you host it.

## The switch from Camic Health

`main` is Camic Care. Camic Health's code is on `old_site`, and it keeps running until the last step here. Point its Coolify resource at that branch before Camic Care is merged into `main`: otherwise a redeploy there picks up the new `docker-compose.prod.yml`.

A release builds and deploys nothing until the variable `HEALTH_URLS` is set. Set it last, after `COOLIFY_APP_UUID` points at the new resource.

1. Cancel the Stripe subscriptions.
2. Take a last backup of the old database.
3. Copy the waiting list, with the names of the old and new database containers. People already on the new list stay as they are.

   ```sh
   docker exec $OLD psql -U camic -d camic -c 'COPY (SELECT id, email, "createdAt", "invitedAt" FROM waitlist_entry) TO STDOUT' > waitlist.tsv
   docker exec -i $NEW psql -U camic -d camic_care \
     -c 'CREATE TABLE waitlist_import (LIKE waitlist_entry)' \
     -c 'COPY waitlist_import (id, email, "createdAt", "invitedAt") FROM STDIN' \
     -c 'INSERT INTO waitlist_entry SELECT * FROM waitlist_import ON CONFLICT DO NOTHING' \
     -c 'DROP TABLE waitlist_import' < waitlist.tsv
   wc -l waitlist.tsv && docker exec $NEW psql -U camic -d camic_care -c 'SELECT count(*) FROM waitlist_entry'
   rm waitlist.tsv
   ```

   Then compare with the numbers at `/admin`, before anyone is invited.

4. Set `COOLIFY_APP_UUID` to the new resource and then `HEALTH_URLS`, and merge the release PR.
5. Move the domains to the new resource and update the variables above.
6. Stop the old resource. Delete it and its volume only when the owner says so.

## Rollback

Run the Release workflow by hand with an earlier SHA. It redeploys those images without building. Migrations aren't undone.

## Better Auth's tables

`packages/db/prisma/schema/auth.prisma` is generated. After upgrading Better Auth or changing its plugins, generate it to a file, compare, and make a migration:

```sh
cd apps/api && pnpm dlx auth@<version> generate --config src/auth.ts --output /tmp/auth.prisma
```

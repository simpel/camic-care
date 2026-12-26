# Infra

Production's Coolify settings as code. [`coolify/config.mjs`](./coolify/config.mjs) is the source of truth for the app's build and health check settings, its scheduled task, and which environment variables it needs.

## Changing something

1. Edit `coolify/config.mjs` and open a PR. CI tests it without touching Coolify.
2. Once it is on `main`: **Actions → Infra → Run workflow**, branch `main`, action `plan`. Read the summary.
3. Run it again with `apply`. App settings take effect on the next deployment.

A change made in Coolify by hand shows up in the next plan, and the next apply undoes it.

## What it doesn't do

- **Secrets.** The config holds names only. Enter values in Coolify; the plan says which are missing, misplaced or unexpected.
- **Domains**, until cutover is done.
- **Creating the app, deploying, or anything to do with the database.** By hand, see [the Coolify guide](../docs/deployment-coolify.md).
- **Deleting.** Something extra in Coolify is reported and left alone.

## Setup, once the app exists in Coolify

1. Coolify, **Settings → Advanced**: turn on API access. The dashboard needs HTTPS.
2. Coolify, **Keys & Tokens → API Tokens**: create a token limited to this one application, with `read`, `write` and `deploy`, and an expiry date. No `delete`, `read:sensitive` or `root`. Without `read:sensitive` the plan can't see the scheduled task's command and says so.
3. GitHub, **Settings → Environments**: create `production` and allow only the `main` branch. Add the secret `COOLIFY_TOKEN` and the variables `COOLIFY_URL` and `COOLIFY_APP_UUID` there. Don't make the token a repository secret: a workflow on any branch could read it.

For a private repository, environments need a paid GitHub plan. Without one, run it from your own machine instead, with the same three variables set:

```sh
node infra/coolify/run.mjs plan
```

If Coolify's API has an IP allowlist, GitHub's hosted runners can't get through. Use a self-hosted runner or your own machine.

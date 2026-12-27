# Status

Last updated 2026-12-25. Tick things off as you go, and delete this file after cutover.

[PR #261](https://github.com/simpel/camic-health/pull/261) is merged into `preview`. `main` hasn't been updated since 2026-07-30 and is 222 commits behind.

## 1. Fix in production now

First check which code production runs: open `/admin/models` as an admin. If it's a 404, production runs `main`.

- [ ] **Clear the Vercel account block.** Nothing can be deployed there until then. AI calls no longer depend on it: they go to Microsoft Foundry (Azure OpenAI).
- [ ] **Chat refuses people in crisis.** The current model's provider blocks suicidal disclosures.
  - If `/admin/models` opens: switch `chat` to a Claude Sonnet 4.5 preset. No deploy needed.
  - If it's a 404: set `AI_MODEL_CHAT=anthropic/claude-sonnet-4.5` for Production in Vercel and redeploy.
- [ ] **Anyone who knows a user's email can sign in as them.** Release commit `151323a` on its own; it cherry-picks cleanly onto `main` (run `git fetch origin pull/261/head` first, its branch is deleted).

> Don't merge `preview` into `main` while Vercel serves production. Builds no longer run migrations, so the site would run against an old schema.

## 2. Check the new version

- [ ] Run it locally, see [README.md](./README.md#environment-variables).
- [ ] Read the crisis replies from the new chat model in `/admin/evals` (run the suite first; needs `AZURE_RESOURCE_NAME`/`AZURE_API_KEY`).
- [ ] Check the wording in `apps/web/app/privacy/page.mdx`. It names Hetzner and no longer claims encryption at rest. Only add that back if the server's disk is encrypted.

## 3. Move to Coolify

Full steps: [docs/deployment-coolify.md](./docs/deployment-coolify.md).

- [ ] Create the Postgres and app resources, with backups on.
- [ ] Check that the old `DATABASE_URL` points at the database with your live users.
- [ ] Deploy to a temporary domain with a copy of production. **No scheduled task yet**, or real users get emails from the copy. If production runs `main`, this applies 61 migrations at once, so check the data afterwards.
- [ ] Test what hasn't been tested yet: the Docker build on Coolify, chat, Google sign-in, Stripe checkout and webhooks, an MCP client, email delivery, generating a hero image, and importing images from the real Blob store.
- [ ] Restore a backup once.
- [ ] Cut over, then merge `preview` into `main`.

## 4. Clean up afterwards

- [ ] Delete the old database project and its Vercel integration, once a backup of the new one has been restored.
- [ ] Delete the old database's API key and project ID from the GitHub repo's secrets and variables.
- [ ] Remove the temporary Blob host from `apps/web/next.config.ts`, once every hero image has been imported.

## Known issues, not fixed

- [ ] During onboarding, the new chat model often puts off billing and technique requests. Crisis handling passed every check. Needs a prompt change.
- [ ] Sign-in links in emails expire after 5 minutes.
- [ ] The `chat-quality` cron exists but isn't in `apps/web/vercel.json`, so it never runs.
- [ ] Some decision log rows are rejected by the database when there were no techniques to choose from. Only affects analytics.
- [ ] `/admin/users` fails without a Stripe key.

## Updates held back

| Package | Why |
| --- | --- |
| `better-auth` 1.7, `mcp-handler` | MCP sign-in moves to a new package, and connected clients need migrating |
| `prisma` 8 | `better-auth` and the Postgres adapter don't support it yet |
| `stripe` above 20 | Pinned on purpose, see `.agents/rules/billing/stripe-webhooks.md` |
| `eslint` above 9, `typescript` above 6 | Lint plugins don't support them yet |

`pnpm audit` still reports a critical `better-auth` issue. That's the sign-in hole above: `151323a` closes it, but the audit only looks at the version number.

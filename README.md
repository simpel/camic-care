# camic-health

Turborepo monorepo for Camic Health, a therapy-support app: talk through techniques with
Claude via a bundled MCP server, backed by a free tier and five paid credit
tiers for AI usage — every account gets every feature (in-app chat, LLM
insights, emailed progress reports included), credits are just what gate
how much AI it can run per month.

See **[FEATURES.md](./FEATURES.md)** for a detailed description of every feature.

## Structure

- `apps/web` — Next.js 16 App Router app: pages, API routes (Stripe, chat, cron),
  Better Auth, the MCP mount, `/learn` articles, email templates
- `packages/ui` — shadcn/ui on Base UI primitives + Tailwind
- `packages/db` — Prisma schema + client (Postgres), shared `./queries`
  data-access layer
- `packages/mcp` — stateless MCP server (Streamable HTTP), mounted into `apps/web`
- `packages/billing` — Stripe: entitlements, subscription state, token metering,
  setup script
- `packages/ai` — Vercel AI SDK + AI Gateway: metered model calls, insights
  engine, chat tools, report generation
- `packages/config` — shared ESLint/TypeScript configs

See [`AGENTS.md`](./AGENTS.md) for repo-wide agent instructions (branch strategy, worktree conventions, and the full package list with links). Each package additionally documents its own commands and conventions in its own `AGENTS.md` or `CLAUDE.md` — see `AGENTS.md`'s "Monorepo structure" section for which is which and why.

## Commands

```sh
pnpm install
pnpm build
pnpm lint
pnpm run check-types
```

## Local database

Postgres with pgvector, in Docker:

```sh
pnpm db:up       # start it and wait until it's ready
pnpm db:deploy   # apply migrations
pnpm db:seed     # demo users and content
```

Set `DATABASE_URL="postgresql://postgres:postgres@localhost:5432/camic"` in both
`packages/db/.env` and `apps/web/.env.local`; `pnpm env:pull` does this for you.
If port 5432 is taken, start with `DB_PORT=5433 pnpm db:up` and change the URL to match.

Production runs on Coolify, see [docs/deployment-coolify.md](./docs/deployment-coolify.md).

## Environment variables

See `.env.example` at the root, `apps/web/.env.example`, and
`packages/db/.env.example`. Billing additionally needs `STRIPE_SECRET_KEY`,
`STRIPE_WEBHOOK_SECRET`,
`AI_GATEWAY_API_KEY`, `CRON_SECRET`, and `REPORT_UNSUBSCRIBE_SECRET`.

## Stripe setup

Two separate concerns, owned by two separate things — see
`packages/billing/AGENTS.md` for the full split:

- **Account connection** (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and the
  `/api/stripe/webhook` endpoint registration): owned by the Stripe native
  integration (Vercel project → Settings → Integrations → Stripe), scoped
  per Vercel environment (sandbox → Preview/Development, live →
  Production). Configure the mode split there — don't hand-set these vars.
- **What we sell**: five paid credit tiers ($1.99–$21.49/month, 100–1200
  credits) plus a $0/month free tier every signup auto-enrolls in — tier
  definitions live in Stripe (Products/Prices tagged and metadata-driven,
  see `docs/plans/credits-billing-stripe-setup.md`) and sync into the local
  `PriceTier` catalog via webhook. No env var carries the price — a change
  in the Stripe Dashboard reaches the app the moment the webhook lands.

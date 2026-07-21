# therapy

Turborepo monorepo for a therapy-support app: talk through techniques with
Claude for free via a bundled MCP server, or subscribe to the paid "Deep
Analytics" tier for in-app chat (no Claude needed), LLM insights, and emailed
progress reports.

See **[FEATURES.md](./FEATURES.md)** for a detailed description of every feature.

## Structure

- `apps/web` — Next.js 16 App Router app: pages, API routes (Stripe, chat, cron),
  Better Auth, the MCP mount, `/learn` articles, email templates
- `packages/ui` — shadcn/ui on Base UI primitives + Tailwind
- `packages/db` — Prisma schema + client (Neon Postgres), shared `./queries`
  data-access layer
- `packages/mcp` — stateless MCP server (Streamable HTTP), mounted into `apps/web`
- `packages/billing` — Stripe: entitlements, subscription state, token metering,
  setup script
- `packages/ai` — Vercel AI SDK + AI Gateway: metered model calls, insights
  engine, chat tools, report generation
- `packages/config` — shared ESLint/TypeScript configs

Each package has its own `CLAUDE.md` with commands and conventions.

## Commands

```sh
pnpm install
pnpm build
pnpm lint
pnpm run check-types
```

## Environment variables

See `.env.example` at the root, `apps/web/.env.example`, and
`packages/db/.env.example`. The paid tier additionally needs `STRIPE_SECRET_KEY`,
`STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_BASE`, `STRIPE_PRICE_METERED`,
`AI_GATEWAY_API_KEY`, `CRON_SECRET`, and `REPORT_UNSUBSCRIBE_SECRET`.

## Stripe setup

Two separate concerns, owned by two separate things — see
`packages/billing/CLAUDE.md` for the full split:

- **Account connection** (`STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`,
  `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, and the
  `/api/stripe/webhook` endpoint registration): owned by the Stripe native
  integration (Vercel project → Settings → Integrations → Stripe), scoped
  per Vercel environment (sandbox → Preview/Development, live →
  Production). Configure the mode split there — don't hand-set these vars.
- **Our product catalog** (the billing meter, product, base price, metered
  graduated price): one-time per Stripe mode, run from a machine with
  network access to `api.stripe.com` — `pnpm --filter @repo/billing
  setup:stripe` (idempotent; prints `STRIPE_PRICE_BASE`/
  `STRIPE_PRICE_METERED` to set per environment, matching that
  environment's mode).

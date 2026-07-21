# therapy

Turborepo monorepo for a therapy-support app: a free MCP server (used from Claude
or any MCP client) plus a paid "Deep Analytics" tier with LLM insights, in-app
chat, and emailed progress reports.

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

One-time per Stripe account/mode: `pnpm --filter @repo/billing setup:stripe`
(idempotent — creates the billing meter, product, base price, and metered
graduated price, then prints the env lines). A webhook endpoint pointing at
`/api/stripe/webhook` must be configured in the Stripe dashboard.

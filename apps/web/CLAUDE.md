# apps/web

## Purpose

Next.js 16 App Router app — pages, API routes, the MCP route, and UI composition. Auth (Better Auth) lives here since sessions are request-scoped to this app.

## Key commands

- `pnpm --filter web dev` — dev server (port 3000)
- `pnpm --filter web build` — production build
- `pnpm --filter web check-types` — typecheck (also runs `next typegen`)
- `pnpm --filter web mcp:inspector` — launch MCP Inspector's UI (paste `http://localhost:3000/api/mcp`, transport Streamable HTTP, header `Authorization: Bearer <MCP_API_KEY>`); requires `pnpm dev` running
- `pnpm --filter web mcp:inspector:cli` — non-interactive `tools/list` check against the local MCP route via `MCP_API_KEY`

## Conventions

- Env vars live in `.env` (local) — see `.env.example` for the full list. `DATABASE_URL`/`DIRECT_URL` are duplicated here from `packages/db/.env` because Next.js only loads env files from the app directory, not the monorepo root.
- Import shadcn primitives from `@repo/ui/shadcn/components/ui/*`, composed components from `@repo/ui/components/*`. Never edit `@repo/ui`'s `src/shadcn/` directly from this app.
- `lib/auth.ts` (server) and `lib/auth-client.ts` (browser) are the only places that construct Better Auth instances — import `auth`/`authClient` from there, don't re-instantiate.
- `app/api/[transport]/route.ts` (matches `mcp-handler`'s expected mount convention — URL is still `/api/mcp`) is auth-gated (Better Auth OAuth session via `withMcpAuth`, or `MCP_API_KEY` bearer token as a dev-only shortcut for non-browser clients like MCP Inspector's CLI) before delegating to `@repo/mcp`'s stateless handler — keep it that way when adding real tools.
- **Paid tier surfaces** (gate everything on `@repo/billing`'s `getEntitlements`/`assertLlmAllowed`, and check `session.user.isAnonymous` separately — anonymous users have real sessions but must never reach checkout):
  - `app/api/stripe/{checkout,portal,webhook}/route.ts` — webhook reads the raw body before parsing, dedupes via the `StripeWebhookEvent` table, and re-fetches the subscription instead of trusting event ordering. Period fields live on the subscription *item* in current Stripe API versions. `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` come from the Stripe native integration (Vercel project → Settings → Integrations → Stripe), scoped sandbox-on-Preview/live-on-Production by the integration itself — see `packages/billing/CLAUDE.md` for the ownership split.
  - `app/api/chat/route.ts` — streaming chat (AI SDK v7) for paid users; all model calls go through `@repo/ai`'s `run-llm` wrappers (never call `generateText`/`streamText` directly).
  - `app/api/cron/reports/route.tsx` — progress-report drain, hit **daily at 06:00 UTC** (see `/vercel.json`); bearer-`CRON_SECRET` auth that fails closed when the env var is unset; one invocation drains the whole due backlog within a time budget; also runs the LLM-usage → Stripe meter reconciliation sweep. Duplicate-send safety = the unique claim row on `NarrativeReport(userId, cadence, periodStart)`, so re-running it manually is always safe.
  - `app/api/reports/unsubscribe/route.ts` — one-click unsubscribe via HMAC token (`REPORT_UNSUBSCRIBE_SECRET`), no login required, fails closed.
  - `emails/` — React Email templates (inline styles only; every report email carries the non-clinical disclaimer and a `List-Unsubscribe` header).
  - `/learn` — MDX articles via `@next/mdx` (`page.mdx` per slug); article metadata lives in `lib/learn.ts` (`ARTICLES`, `LEARN_SLUGS`, `learnUrl`) and is shared by the learn index, homepage cards, pricing page, insights UI, and report emails.
  - `/you` (post-login home) is a dashboard for paid users — a diagnostics panel (streak, last check-in, windowed mood trend, all cheap in-code reads via `@repo/db/queries` — no LLM call) plus a two-column grid of recent sessions and a check-in graph — with a "Start new session" nudge into `/you/session`. Free users still see the locked `YouTeaser` on `/you` itself. `/you/session`, `/you/{insights,sessions,billing,settings}` — insights and chat render a locked/paywall state for free users **without** making any LLM call. `/you/session` renders an ephemeral, template-based greeting (no LLM call) as the first chat message; a real `ChatThread` is only created once the user sends their first message (via `/api/chat`, which also assigns that thread's `slug` at that point, soft-navigating the URL to its permalink). `/you/sessions/{slug}` is the single unified session-detail route — it resolves against both `ChatThread` (continuable) and `ConversationSummary` (read-only, Claude-originated) by slug.
- `proxy.ts` (Next 16's renamed `middleware.ts`) does two things: (1) answers CORS (incl. OPTIONS preflight) with `Access-Control-Allow-Origin: *` for the MCP OAuth + transport endpoints (`/api/auth/mcp/*`, `/api/mcp`) so browser-based MCP clients (claude.ai, Inspector's "Direct" mode) can reach them — these authenticate with a bearer token/PKCE, never cookies, so wildcard-origin is safe; Better Auth also sets `*` on the actual responses. (2) Injects an `x-pathname` request header on page routes so authed layouts can build redirect-after-login URLs. The credentialed session endpoints (`/api/auth/sign-in/*`, `get-session`) deliberately get **no** CORS — they must stay same-origin, which is why `lib/auth-client.ts` sets no `baseURL` (defaults to the current origin) and `auth.ts` trusts `VERCEL_URL` + `AUTH_TRUSTED_ORIGINS` for CSRF on preview deploys.

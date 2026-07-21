# @repo/billing

## Purpose

Stripe integration and the entitlements layer for the paid "Deep Analytics"
tier: subscription state, the LLM-token billing meter, and the single
"is this user allowed to use paid AI features" gate that every surface
(web routes, MCP tools, `@repo/ai`) calls.

## Key commands

- `pnpm --filter @repo/billing check-types` — type-check the package.
- `pnpm --filter @repo/billing setup:stripe` — idempotent one-time setup of
  our own catalog: the billing meter (`therapy_usage_billing`, summing
  payload key `value`), the "Deep Analytics" product, the base monthly
  price, and the metered graduated price. Reads `STRIPE_SECRET_KEY` from
  the environment it's run in; prints the resulting price IDs to copy into
  `STRIPE_PRICE_BASE`/`STRIPE_PRICE_METERED` for that same mode. Safe to
  re-run; skips anything that already exists. Run once per Stripe mode
  (sandbox and live each need their own meter/product/prices) — from
  whichever machine has a `STRIPE_SECRET_KEY` for that mode and network
  access to `api.stripe.com` (e.g. your laptop; Vercel's own build/runtime
  network works too, this repo's CI does not need to).

## Division of ownership: Vercel's Stripe integration vs. this package

The Stripe **native integration** (Vercel dashboard → project → Settings →
Integrations → Stripe) owns the account connection: it provisions and
scopes `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`,
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, and `STRIPE_WEBHOOK_SECRET` per Vercel
environment (sandbox mode → Preview/Development, live mode → Production),
and can register the webhook endpoint itself. Don't hand-edit those four
vars or hand-create a webhook endpoint — configure the split through the
integration's own settings; anything set by hand is liable to be
overwritten on its next sync.

This package (and `scripts/stripe-setup.ts`) only ever owns what the
integration has no way to know about — our product catalog
(meter/product/prices) and the entitlements/webhook-handling business
logic below. `STRIPE_PRICE_BASE`/`STRIPE_PRICE_METERED` are catalog IDs we
set ourselves, per environment, to match whichever mode that environment's
integration-provisioned `STRIPE_SECRET_KEY` is in.

## Conventions

- `getEntitlements(userId)` / `assertLlmAllowed(userId)` in
  `src/entitlements.ts` are the only sanctioned way to answer "paid?" /
  "has tokens left?". They are pure DB reads (User email + Subscription +
  BillingAccount + a `LlmUsage` sum over the current period) — **never**
  call the Stripe API on a request hot path.
- `ADMIN_EMAILS` (comma-separated, case-insensitive, see `.env.example`) is
  an allowlist checked inside `getEntitlements` — a matching email gets
  `paid`/`canUseLlm` for free with no Subscription row, no Stripe customer
  involved. This is separate from `User.role === "admin"` (gates the
  content-management `/admin` CMS area, unrelated to billing).
- Included allowance and pricing knobs live in `src/plans.ts`
  (`INCLUDED_TOKENS_PER_PERIOD`, `METER_EVENT_NAME`, env price-ID
  accessors). Change numbers there, nowhere else.
- Meter design: **all** tokens are reported to Stripe's meter; the metered
  price's graduated tiers make the first `INCLUDED_TOKENS_PER_PERIOD`
  tokens $0. "No overage unless opted in" is enforced app-side via
  `canUseLlm` (`BillingAccount.overageOptIn`) — a non-opted-in user is
  short-circuited before any model call, so their metered line item stays $0.
- Meter events are idempotent: the `LlmUsage` row id is the Stripe
  `identifier`. `reportUsageToStripe(rowId)` is fired after responses (via
  `after()`/defer); `sweepUnreportedUsage()` (called from the daily cron)
  re-reports anything that slipped through. Rows for users without a
  BillingAccount are marked reported-skipped so the sweep never spins.
- The webhook route (`apps/web/app/api/stripe/webhook`) treats events as
  "something changed" signals: it dedupes on the event id
  (`StripeWebhookEvent` table) and re-fetches the subscription rather than
  trusting event payloads/ordering. Subscription period fields live on the
  subscription **item** in current Stripe API versions.
- `stripe` is pinned to v20.x deliberately: v21+ wraps `*_decimal` fields
  in a branded `Decimal` type whose constructor isn't exported from the
  public types, which breaks `unit_amount_decimal` string literals.

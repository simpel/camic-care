# @repo/billing

## Purpose

Stripe integration and the entitlements layer for the paid "Deep Analytics"
tier: subscription state, the LLM-token billing meter, and the single
"is this user allowed to use paid AI features" gate that every surface
(web routes, MCP tools, `@repo/ai`) calls.

## Key commands

- `pnpm --filter @repo/billing check-types` — type-check the package.
- `pnpm --filter @repo/billing setup:stripe` — idempotent one-time setup of
  the billing meter (`therapy_usage_billing`, summing payload key `value` —
  matching the dashboard-created meter), the "Deep Analytics" product, the
  base monthly price, and the metered graduated price. Reads
  `STRIPE_SECRET_KEY`; prints the env lines to copy. Safe to re-run; skips
  anything that exists. Run once per account **and mode** (test/sandbox and
  live each need their own meter/product/prices).

## Conventions

- `getEntitlements(userId)` / `assertLlmAllowed(userId)` in
  `src/entitlements.ts` are the only sanctioned way to answer "paid?" /
  "has tokens left?". They are pure DB reads (Subscription + BillingAccount
  + a `LlmUsage` sum over the current period) — **never** call the Stripe
  API on a request hot path.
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

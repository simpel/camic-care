# @repo/billing

## Purpose

Stripe integration and the entitlements layer for the paid "With Insights"
tier: subscription state, the LLM-token billing meter, and the single
"is this user allowed to use paid AI features" gate that every surface
(web routes, MCP tools, `@repo/ai`) calls.

## Key commands

- `pnpm --filter @repo/billing check-types` — type-check the package.
- `pnpm --filter @repo/billing test` — vitest unit tests (meter sweep,
  entitlements, subscription sync). These are regression tests for specific
  billing failures, not coverage for its own sake — each one names the bug it
  guards against; see `docs/stripe-implementation-review.md`.
- `pnpm --filter @repo/billing setup:stripe` — idempotent one-time setup of
  our own catalog: the billing meter (`therapy_usage_billing`, summing
  payload key `value`), the "With Insights" product, the base monthly
  price, and the metered graduated price. Reads `STRIPE_SECRET_KEY` from
  the environment it's run in; prints the resulting price IDs to copy into
  `STRIPE_PRICE_BASE`/`STRIPE_PRICE_METERED` for that same mode. Safe to
  re-run; skips anything that already exists. Run once per Stripe mode
  (sandbox and live each need their own meter/product/prices) — from
  whichever machine has a `STRIPE_SECRET_KEY` for that mode and network
  access to `api.stripe.com` (e.g. your laptop; Vercel's own build/runtime
  network works too, this repo's CI does not need to). The same underlying
  function (`setupStripeCatalog` in `src/stripe-catalog.ts`) also backs the
  "Sync Stripe catalog" button on `/admin/billing`, for re-syncing an
  already-bootstrapped environment (e.g. after a plan rename) without shell
  access to that environment's `STRIPE_SECRET_KEY` — the button runs against
  whichever mode that deployment's Vercel Stripe integration provisioned.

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
  checked inside `getEntitlements` and returned as `isAdmin` — informational
  only, it grants **no** paid features by itself. An admin who needs paid
  access gets the same `FreePaidTier` grant anyone else would (see below).
  This is also separate from `User.role === "admin"` (gates the
  content-management `/admin` CMS area, unrelated to billing).
- `FreePaidTier` is an explicit per-profile admin grant (no Subscription
  row, no Stripe customer) that counts as paid everywhere: `paid` in
  `getEntitlements`, and `paidProfileWhere()` — the shared Prisma
  `Profile` where-clause the report/reminder/prompt crons use to find their
  batch of paid users. Any code deciding "is this profile paid?" in bulk
  (rather than one `userId` via `getEntitlements`) should use
  `paidProfileWhere()` rather than re-deriving the check from `Subscription`
  alone, or it'll silently miss `FreePaidTier` grants — exactly the bug this
  fixed (the three crons previously queried `Subscription` directly and
  never saw `FreePaidTier`-granted users).
- Included allowance and pricing knobs live in `src/plans.ts`
  (`INCLUDED_TOKENS_PER_PERIOD`, `METER_EVENT_NAME`, env price-ID
  accessors). Change numbers there, nowhere else.
- Meter design: **all** tokens are reported to Stripe's meter; the metered
  price's graduated tiers make the first `INCLUDED_TOKENS_PER_PERIOD`
  tokens $0. "No overage unless opted in" is enforced app-side via
  `canUseLlm` (`BillingAccount.overageOptIn`) — a non-opted-in user is
  short-circuited before any model call, so their metered line item stays $0.
- **The billable unit is a raw token, and cost is tracked separately.** One
  `LlmUsage.totalTokens` counts the same against the allowance whichever model
  produced it, because that's what the plan sells (a token allowance, overage
  per 1M tokens) and what every user-facing surface says. Real cost varies by
  ~100x across the catalogue, so each row *also* stores `costMicroUsd` priced
  at call time (@repo/ai's `MODEL_PRICES`); `/admin/billing` sums it per model.
  Two consequences to respect when changing models or plan numbers:
  - A model whose *blended* rate exceeds the overage rate (currently $5/1M)
    means overage is sold below cost. Sonnet-class ($3/$15 per Mtok) lands
    around $3.70/1M on a chat-shaped mix and is the practical ceiling; check
    the admin panel after any tier change.
  - Re-denominating the allowance in cost instead of tokens would change what
    "2M tokens included" means, so it's a pricing decision, not a refactor:
    it needs the Stripe meter's unit, the graduated price tiers
    (`src/stripe-catalog.ts`), and the `/pricing` + `/you/billing` copy moved
    together.
- The Stripe client pins `apiVersion` explicitly (`src/stripe.ts`). It's typed
  as the SDK's own `LatestApiVersion` literal, so bumping the `stripe`
  dependency is a **type error** until the constant is updated — deliberately,
  because this code reads version-sensitive fields (subscription-*item*
  periods, `invoice.parent.subscription_details`). Read the API changelog
  before changing it.
- Meter events are idempotent: the `LlmUsage` row id is the Stripe
  `identifier`. `reportUsageToStripe(rowId)` must be **awaited** — via
  `after()`/defer on a request path, inline in a cron. An unawaited report is
  only *started* before the caller returns, and serverless can freeze the
  instance before it lands.
- `sweepUnreportedUsage()` re-reports anything that slipped through, from its
  own **daily** cron (`/api/cron/usage-sweep`) — deliberately **not** bolted
  onto the reports cron, so billing correctness doesn't depend on an email
  feature succeeding. Rows for profiles without a BillingAccount are marked
  reported-skipped so the sweep never spins on them.
- Daily is a plan constraint (no sub-daily crons available), not a preference,
  and it has a consequence: one invocation is the only chance to clear a
  backlog until tomorrow. So the sweep **drains in batches** with a cursor and
  a time budget rather than taking a single capped page. The cursor is load-
  bearing — a failed row still matches the where-clause, so re-running the same
  query would re-select it forever. `moreAvailable` means it stopped with work
  outstanding and that usage stays unreported for another day; it deserves an
  alert, not just a log line.
- The sweep isolates every row (`try`/`catch` per row) and rows have a
  terminal state (`unreportableAt`). Stripe rejects meter events older than 35
  days, so without both, one un-reportable row at the head of the oldest-first
  queue silently halts *all* metered billing. Don't "simplify" that loop.
  `reportUsageToStripe` returning a `ReportOutcome` instead of throwing on a
  Stripe rejection is what makes this work; it still throws on local/database
  failures, which the caller can't route around.
- A `200` from `billing.meterEvents.create()` only means "accepted for
  validation". Stripe reports rejections asynchronously as **thin events** to
  `/api/stripe/meter-errors`, which has its own event destination and its own
  `STRIPE_METER_WEBHOOK_SECRET` (not the same value as
  `STRIPE_WEBHOOK_SECRET`). That endpoint is the only signal that metering has
  broken — without it, usage vanishes with nothing logged anywhere.
- A `FreePaidTier` grant has no subscription and therefore no billing period.
  `getEntitlements` synthesises a monthly window from the grant date
  (`compedPeriod`) so comped accounts are capped at the same included
  allowance. Removing that fallback silently restores unlimited LLM spend.
- The webhook route (`apps/web/app/api/stripe/webhook`) treats events as
  "something changed" signals: it dedupes on the event id
  (`StripeWebhookEvent` table) and re-fetches the subscription rather than
  trusting event payloads/ordering. Subscription period fields live on the
  subscription **item** in current Stripe API versions.
- `StripeWebhookEvent` separates **claimed** (`processedAt`, written before the
  work) from **completed** (`completedAt`, written only after it succeeds). A
  failure leaves the claim incomplete and returns 5xx so Stripe redelivers —
  it retries with backoff for ~3 days, a bounded safety net. Never go back to
  "record the id, swallow the error, return 200": that makes every transient
  failure permanent, and a dropped `customer.subscription.deleted` leaves a
  cancelled customer with paid access indefinitely.
- All `Subscription` writes go through `src/sync.ts`, shared by the webhook and
  the post-checkout return page (`/you/billing?session_id=…`, the only
  recovery path when a webhook is dropped). Re-fetching guards against a stale
  *payload*; the `stripeCreatedAt` comparison guards against a stale
  *subject* — a late event for a subscription the profile has already replaced
  must not overwrite the newer one.
- The checkout route refuses to start a second Checkout Session for a profile
  that already has a subscription. The local mirror is one row per profile, so
  a duplicate subscription would overwrite the first and be invisible
  in-product while Stripe billed for both.
- `stripe` is pinned to v20.x deliberately: v21+ wraps `*_decimal` fields
  in a branded `Decimal` type whose constructor isn't exported from the
  public types, which breaks `unit_amount_decimal` string literals.

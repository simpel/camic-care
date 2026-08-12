# @repo/billing

## Purpose

Stripe integration and the entitlements layer for the product's paid tiers:
subscription state, and the single "does this account still have AI credits"
gate that every surface (web routes, MCP tools, `@repo/ai`) calls before an
LLM call. There is no free/paid feature-access split — every user can use
every feature; credits are the only thing that gates.

## Key commands

- `pnpm --filter @repo/billing check-types` — type-check the package.
- `pnpm --filter @repo/billing test` — vitest unit tests (entitlements,
  subscription sync, webhook idempotency helpers). These are regression tests
  for specific billing failures, not coverage for its own sake — each one
  names the bug it guards against.

## What we sell

Five paid credit tiers — **$1.99 (100 credits) / $3.90 (200) / $7.64 (400) /
$14.96 (800) / $21.49 (1200) per month** — plus a **$0/month free tier**
every signup is auto-enrolled in (see "Free-tier enrollment at signup"
below). Tier definitions (price, name, credits) live entirely in Stripe,
webhook-synced into the local `PriceTier` table (`catalog-sync.ts`) — see
"Division of ownership" below for exactly which Product/Price metadata
drives that sync, and `docs/plans/credits-billing-stripe-setup.md` for the
one-time Dashboard setup.

Signup is a **backend-created Stripe Checkout Session**
(`checkout.ts`'s `createCheckoutSession`, hit via `/api/billing/checkout`).
An existing subscriber switches tiers through a **direct backend call**
(`switchTier`, `/api/billing/switch-tier`) rather than a new Checkout Session
— see "Switch tier" in `docs/plans/credits-billing-migration.md` for why that
path deliberately doesn't write credits itself. Subscription
management (cancel, payment method, invoices) is a scoped Stripe Customer
Portal session (`createPortalSession`, `/api/billing/portal`) — scoped to
exclude plan-switching, since that's this package's own
`/api/billing/switch-tier` job, not the Portal's. There is no billed
overage: a tier's credits are what it includes, full stop.

This replaced an earlier flat **$1.99/month Stripe Payment Link** model with
a soft AI-usage cap (see `docs/plans/credits-billing-migration.md` for the
full migration, and `docs/plans/credits-billing-stripe-setup.md` for the
Payment-Link-era env var it made dead). This package owns nothing about
*what* is sold (that's the `PriceTier` catalog, driven by Stripe); it owns
identifying who bought it and mirroring their subscription/credit state
locally.

## Division of ownership: Vercel's Stripe integration vs. this package

The Stripe **native integration** (Vercel dashboard → project → Settings →
Integrations → Stripe) owns the account connection: it provisions and
scopes `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` per Vercel
environment (sandbox mode → Preview/Development, live mode → Production),
and can register the webhook endpoint itself. Don't hand-edit those two
vars or hand-create a webhook endpoint — configure the split through the
integration's own settings; anything set by hand is liable to be
overwritten on its next sync.

`STRIPE_PAYMENT_LINK_URL` is a dead env var from the earlier Payment Link
model — nothing in code reads it anymore (see
`docs/plans/credits-billing-stripe-setup.md` step 4); remove it from Vercel
rather than treating it as still integration-managed.

## Attribution: how a checkout gets linked to a profile

`createCheckoutSession` (`src/checkout.ts`) stamps `metadata.profileId` on
both the Checkout Session and (via `subscription_data.metadata`) the
subscription it creates — real backend-set metadata, not a query-param
scheme. Its `success_url` is `/checkout/return` with `session_id` and a
`returnPath` query param baked in (the page the checkout was started from);
`apps/web/app/checkout/return/route.ts` is that fixed target —
`reconcileCheckoutSession` re-fetches the session, syncs the subscription,
then redirects back to `returnPath` (falling back to `/profile/billing` for
anything unsafe) with `?upgraded=1`, which `CheckoutUpgradeToast`
(`apps/web/src/components/`) turns into a success toast on landing.

`resolveProfileId` in `src/sync.ts` resolves a subscription to a profile via
`subscription.metadata.profileId` first, falling back to
`BillingAccount.stripeCustomerId` — the fallback exists only for
subscriptions created under the earlier Stripe Payment Link model (no
backend-created session, so no `metadata.profileId` to read), which route
attributes via `client_reference_id` at checkout-completion time instead;
`ensureBillingAccountFromCheckoutSession` still handles that legacy path in
`checkout.session.completed`. Every current signup goes through
`createCheckoutSession`, so the fallback should see decreasingly little
traffic.

## Top-ups (one-off credit packs)

A credit pack is a `mode: "payment"` Checkout Session
(`createTopUpCheckoutSession`, hit via `/api/billing/credit-packs/checkout`),
granted by `topup.ts` from two independent paths that race freely and dedupe
on `CreditPackPurchase.stripeCheckoutSessionId`: the webhook's
`checkout.session.completed` branch for `session.mode === "payment"`, and
`/checkout/return`'s `kind=topup` recovery path.

**A top-up session must set `customer_creation: "always"`.** Stripe defaults
payment-mode sessions to `if_required`, and a plain card payment requires
nothing — so the completed session comes back with `customer: null`,
`ensureBillingAccountFromCheckoutSession` (which needs a customer id)
silently no-ops, and a buyer who has no `BillingAccount` row yet has nowhere
for the credits to land. `BillingAccount.stripeCustomerId` is non-nullable,
so the row genuinely cannot be created without a Customer. That is not a
hypothetical state: `enrollFreeTier` never throws and quietly gives up when
the $0 `PriceTier` is missing or Stripe is unreachable, and dev-seeded users
only get a `BillingAccount` if they were seeded onto a tier. The failure was
silent from both ends — the webhook 500'd into Stripe's retry queue and
`/checkout/return` swallowed the throw and redirected to an unchanged
balance — so the customer was charged and saw a normal-looking return with
no credits and no error.

Both grant paths now check for the `BillingAccount` up front and return
`"no_billing_account"` rather than letting `addMilliCreditsLocked`'s UPDATE
match zero rows and throw from inside raw SQL. That outcome is terminal, not
retryable (redelivering the event does not create the missing row): the
webhook logs and completes the claim, and `/checkout/return` redirects with
`?topup=failed`, which `CheckoutUpgradeToast` turns into an error toast
telling the buyer to contact support. Never let a paid-but-ungranted top-up
redirect look like a successful one.

## Free-tier enrollment at signup

Every new Profile is auto-enrolled in a real, Stripe-backed $0/month
subscription — not a synthetic local entitlement — the moment it's created,
so a brand-new user has a `BillingAccount`/`Subscription`/starting
`creditsBalance` from first contact instead of only gaining one at first
paid checkout. `src/free-tier.ts`'s `enrollFreeTier(profileId, email)` is
called from `apps/web/lib/auth.ts`'s Better Auth `user.create.before` hook
(the one chokepoint every Profile — guest or real — is minted through),
deferred into `after()` so Stripe's request latency never gates the page
load that triggered the signup.

The free tier is not a distinct concept in the data model: it's whichever
active `PriceTier` has `unitAmountCents === 0` (`findActiveFreeTier` in
`free-tier.ts`), flowing through the exact same `Subscription`/
`BillingAccount`/`CreditTransaction` machinery as any paid tier. Enrollment
creates a Stripe Customer, upserts `BillingAccount`, calls
`stripe.subscriptions.create()` directly against that Price (no Checkout
Session, no user-visible payment step — a $0 Price needs no payment method),
and syncs the result through `syncNewSubscriptionWithInitialGrant` (the same
"create subscription row + grant its tier's credits, exactly once" helper
`handleCheckoutSessionCompleted` uses), synchronously in the signup path.
`enrollFreeTier` never throws — every Stripe/DB call is wrapped, and a
profile that fails enrollment is simply left with no `Subscription` yet,
which every existing "is this profile paid / does it have credits" check
already treats correctly.

Because the write is synchronous but not transactional with the Stripe call
itself, a crash between `stripe.subscriptions.create()` succeeding and the
local sync landing would otherwise strand a Stripe subscription with no
local credits grant. The webhook's `customer.subscription.created` handler
(`apps/web/app/api/stripe/webhook/route.ts`) exists as the defensive
reconciliation path for exactly that: it's the one event in
`SUBSCRIPTION_SYNC_EVENTS` that goes through
`syncNewSubscriptionByIdWithInitialGrant` rather than the plain
`syncSubscriptionById` every other status-only event uses. It's idempotent
with the synchronous write for free: `resolveAndUpsertSubscription`'s
`previous` check makes the initial-grant a no-op on any replay once a
`Subscription` row for that subscription id already exists, regardless of
whether the signup path's own call or this webhook redelivery got there
first (this also makes it safe for the same event on an ordinary paid
Payment-Link signup, which Stripe also emits `customer.subscription.created`
for — it just finds the row already synced and skips the grant).

Bootstrapping the $0 `PriceTier` row itself is a one-time concern, not part
of this flow: `catalog-sync.ts`'s webhook-driven sync is not retroactive, so
a Price created (or tagged `app_tier`/given `credits` metadata) before the
webhook endpoint was registered needs a manual backfill —
`pnpm --filter @repo/billing bootstrap:price-tier <stripePriceId>`
(`scripts/bootstrap-price-tier.ts`) reuses `syncPriceTierFromPrice` to upsert
one `PriceTier` row directly from the Stripe API. Safe to re-run.

## Conventions

- **There is no free/paid feature split.** Every user — on the $0 tier or
  any paid tier — can use every feature (techniques, memory, checkins,
  session history/analysis, deep insights, in-app chat, progress reports,
  goal tracking). The only remaining gate is credits: an LLM-costing call
  debits `BillingAccount.creditsBalance`, and a zero balance blocks further
  LLM use. Non-LLM reads/writes are never gated for anyone. See issue #113
  ("Remove gated-feature tiering") for the removal of the old tier-based
  gate (`Entitlements.paid`, `NotSubscribedError`,
  `packages/billing/src/features.ts`'s `Feature`/`Tier`/`FEATURE_TIER`,
  `canAccessFeature` — none of that exists anymore).
- `getEntitlements(userId)` / `assertLlmAllowed(userId)` in
  `src/entitlements.ts` are the only sanctioned way to answer "has credits
  to make an LLM call?" — that's the **only** thing they gate now.
  `assertLlmAllowed` throws `UsageLimitError` when `creditsBalance <= 0`,
  full stop; there's no separate "not subscribed" case (`NotSubscribedError`
  was removed along with the tier gate). They're pure DB reads (User role +
  Subscription + BillingAccount) — **never** call the Stripe API on a
  request hot path.
- `User.role === "admin"` is checked inside `getEntitlements` and returned as
  `isAdmin` — informational only, it grants **no** credits or special access
  by itself. This reads the same `role` field that gates the
  content-management `/admin` CMS area (`apps/web/lib/require-admin.ts`), but
  the two checks are kept as separate call sites/predicates on purpose, so
  "can manage content" and "has AI credits" can't drift into meaning the
  same thing by accident.
- `paidProfileWhere()` matches anyone with a real Subscription row —
  effectively all signed-up users, since free-tier enrollment gives everyone
  one (see issue #110/#115). It's still exported and used by the
  report/reminder/prompt/usage-alert crons to find their batch of profiles;
  `PAID_STATUSES`/`status`/`periodStart`/`periodEnd` on `Entitlements` stay
  informational (a subscription's billing-period bookkeeping), they just
  don't gate anything by themselves anymore — only `creditsBalance` does,
  via `canUseLlm`. The old admin-comp mechanism (`FreePaidTier`, a row with
  no Subscription that counted as paid) no longer exists: a comp is now a
  real Stripe subscription with a 100%-off coupon, flowing through the same
  `subscription` branch with no special case (see
  `apps/web/app/api/admin/users/[userId]/free-paid-tier/route.ts`).
- The legacy included-allowance knobs live in `src/plans.ts`
  (`INCLUDED_USAGE_SHARE`, `includedUsageMicroUsd`) — informational only now
  (see "What we sell" above), not the current pricing model. It's also
  exported as the pure subpath `@repo/billing/plans` so client-bundled
  billing UI (`/profile/billing`) can read plan constants without pulling
  Prisma in; the file carries no imports at all, since tier prices/names/
  credits are no longer constants it could hold.
- No tier's price is a literal or a build-time value anywhere — each lives on
  its `PriceTier` row, read directly (`prisma.priceTier.findMany`) wherever
  the catalog needs to be shown. `catalog-sync.ts`'s `getBasePriceUsdCents()`
  is the one exception: a plain DB read of the lowest-priced active paid
  tier, used only where legacy single-price copy hasn't migrated to the
  per-tier catalog yet. The `PriceTier` table is
  webhook-synced from Stripe (`price.*`/`product.*` events, see the module
  doc comment above) — that webhook is the *only* source of truth for price,
  so a change in the Stripe Dashboard reaches every caller the moment the
  webhook lands, no build or deploy involved. There used to be a separate
  build-time fetch (`scripts/fetch-price.mjs` writing a committed
  `generated/price.json`) feeding a `BASE_PRICE_USD_CENTS` constant in
  `plans.ts`; it was removed because it was a second, out-of-band price
  source that could drift from the `PriceTier` catalog the rest of the
  package already trusted. Never reintroduce a cached/literal copy of the
  price — always call `getBasePriceUsdCents()`.
- **`canUseLlm` gates purely on `BillingAccount.creditsBalance > 0` —
  `includedUsageMicroUsd` no longer feeds it.** `includedUsageMicroUsd(basePriceUsdCents)`
  (60% of the plan price, measured at provider cost) is now informational
  only, used by admin cost/margin views and legacy copy that hasn't migrated
  to the tier catalog's per-tier `credits` figure — it exists so a single
  heavy user's cost doesn't run away unnoticed, not to gate anything.
  `canUseLlm`/`getEntitlements` stay a plain read for UI decisions ("can this
  user use AI at all" — `apps/web/app/api/chat/route.ts`,
  `@repo/mcp`'s `insights-deep.ts`); they don't gate any specific call.
- **The per-call gate, as of Phase 5, is reserve->call->settle, not a
  balance check.** `reserveCredits(profileId, feature, estimate)` atomically
  decrements the balance by a per-feature credit estimate
  (`@repo/ai`'s `estimateMilliCreditsForResolution`, computed from the
  feature's *resolved* `ModelPreset` — model + margin — rather than a frozen
  per-feature constant, since presets are admin-editable at any time; see
  `packages/ai/CLAUDE.md`) and inserts a
  `CreditHold` row, throwing `UsageLimitError` when the estimate doesn't fit —
  this, not `assertLlmAllowed`'s old `balance > 0` check, is what
  `packages/ai/src/run-llm.ts`'s three wrappers call before touching the
  provider. `settleHold(holdId, actualCredits)` reconciles the hold against
  the call's real cost once it's known (refund an overestimate, top up an
  underestimate, floored at zero same as `debitCredits`), writes the one
  `CreditTransaction` debit row for the *actual* amount, and deletes the
  hold — wired into `recordUsage`'s `onFinish`/success path in `run-llm.ts`.
  `releaseHold(holdId)` returns the full estimate with no ledger row, for any
  path that spent nothing (a call that errored before reaching the provider,
  or a stale hold reclaimed by the sweeper). `creditsForCostMicroUsd`
  converts a provider-cost figure into credits (rounding up) either way.
  Every one of these follows the same log-and-swallow posture as the rest of
  this file: a settle/release failure must never surface as a user-facing
  error, since the model call itself already succeeded or never started —
  it just leaves the hold for `apps/web/app/api/cron/credit-hold-sweep`
  (`sweepStaleHolds`, ~15 minute cutoff) instead of losing it.
  `debitCredits(profileId, credits)` (the old post-hoc atomic conditional
  decrement) is still exported and still has its own tests, but nothing in
  `run-llm.ts` calls it anymore — kept as a lower-level primitive rather than
  removed, since the reserve/settle path is built on the same floor-at-zero
  raw-SQL shape it introduced.
- **The unit of account is one micro-USD of AI usage cost**, not a token.
  Every `LlmUsage` row carries `costMicroUsd` — what the call cost at the
  rates of the model that served it, priced at write time by @repo/ai's
  `usageCost` and frozen there. That single number is what the included
  allowance is measured against and what `/profile/billing`, `/admin/billing`,
  and `/admin/users/[userId]` display. Tokens are still recorded and shown,
  but they gate nothing: the same 2M tokens is worth 8 cents of work on the
  extraction tier and $7 on a conversation-tier model, so a token is not a
  unit of value.
  - A model missing from `MODEL_PRICES` is charged at @repo/ai's
    `FALLBACK_PRICE` (Sonnet-class) rather than at zero. Those rows set
    `costEstimated`, and `/admin/billing` flags them.
  - Subscribers get one warning email at `USAGE_ALERT_THRESHOLD` (80%) of the
    included allowance per period — `apps/web/app/api/cron/usage-alerts`,
    idempotent via `UsageAlert` claim rows. It's transactional (no
    unsubscribe): it's a notice about the plan they pay for.
- **Admin cost/margin visibility** (`apps/web/app/admin/billing/page.tsx`,
  `apps/web/app/admin/users/[userId]/page.tsx`): since each tier is a fixed
  price for a fixed credit allotment, a heavy user's real AI cost can exceed
  what their tier charges — these pages exist to make that visible per-user
  and app-wide, using `getUsageCostSummary`/`getUsageCostByProfile`
  (`packages/db/src/queries/usage.ts`) against the profile's subscribed
  `PriceTier`.
- The Stripe client pins `apiVersion` explicitly (`src/stripe.ts`). It's typed
  as the SDK's own `LatestApiVersion` literal, so bumping the `stripe`
  dependency is a **type error** until the constant is updated — deliberately,
  because this code reads version-sensitive fields (subscription-*item*
  periods, `invoice.parent.subscription_details`). Read the API changelog
  before changing it.
- `pruneWebhookEventLog()` (`src/meter.ts` — the name predates this file
  losing its metering code, kept since it's still where the webhook
  idempotency helper lives) trims the `StripeWebhookEvent` ledger, from its
  own **daily** cron (`/api/cron/webhook-prune`).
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
  the post-checkout return page (`/profile/billing?session_id=…`, the only
  recovery path when a webhook is dropped). Re-fetching guards against a stale
  *payload*; the `stripeCreatedAt` comparison guards against a stale
  *subject* — a late event for a subscription the profile has already replaced
  must not overwrite the newer one.
- `stripe` is pinned to v20.x deliberately: v21+ wraps `*_decimal` fields
  in a branded `Decimal` type whose constructor isn't exported from the
  public types, which breaks `unit_amount_decimal` string literals.

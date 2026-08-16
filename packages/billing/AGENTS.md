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

Split into `.agents/rules/billing/conventions.md` — this section alone was over Antigravity's ~12,000-character nested-file limit combined with everything above (root `AGENTS.md`'s "Monorepo structure" section explains why). Claude Code pulls it in below; Antigravity loads it independently, glob-scoped to `packages/billing/**`.

@../../.agents/rules/billing/conventions.md

---
trigger: glob
glob: packages/billing/**
description: "@repo/billing credit grant paths — one-off top-up packs (and why customer_creation must be \"always\"), and the real Stripe-backed $0 subscription every signup is auto-enrolled in. Also loaded via packages/billing/AGENTS.md's import for Claude Code."
---

# @repo/billing — credit grant paths

The two ways credits arrive: a one-off pack, and the free-tier subscription
every signup gets. Both share a hazard — a Stripe-side success with no local
`BillingAccount` to land on — so both are written to make that outcome loud
rather than silent. Spending what they grant is
`.agents/rules/billing/credit-accounting.md`.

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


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
every signup is auto-enrolled in (see "Free-tier enrollment at signup" in
`.agents/rules/billing/credit-grants.md`). Tier definitions (price, name, credits) live entirely in Stripe,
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

## Credit grant paths

Top-ups and free-tier enrollment are split into `.agents/rules/billing/credit-grants.md` to keep this file under Antigravity's ~12,000-character nested-file limit (root `AGENTS.md`'s "Monorepo structure" section explains why). Claude Code pulls it in below; Antigravity loads it independently, glob-scoped to `packages/billing/**`.

@../../.agents/rules/billing/credit-grants.md

## Conventions

Split across three files under `.agents/rules/billing/` — entitlements/pricing, credit accounting, and Stripe webhook handling — each independently under Antigravity's ~12,000-character nested-file limit (root `AGENTS.md`'s "Monorepo structure" section explains why). Claude Code pulls all three in below; Antigravity loads them on its own, glob-scoped to `packages/billing/**`.

@../../.agents/rules/billing/conventions.md
@../../.agents/rules/billing/credit-accounting.md
@../../.agents/rules/billing/stripe-webhooks.md

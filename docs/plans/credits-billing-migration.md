# Credits-based subscription billing: migration plan

Status: **implemented** (#93). Produced by working the wayfinder map at [github.com/simpel/camic-health#81](https://github.com/simpel/camic-health/issues/81) — every ticket linked below has the full discussion; this document is the synthesized result, not a replacement for it. See `packages/billing/CLAUDE.md` for the current, maintained description of what's sold and how — this doc is kept as the design record, not updated as the implementation drifts further from it.

## What's changing

Replacing the existing flat $1.99/mo plan (Payment Link + soft AI-usage cap, see `packages/billing`) with five credit tiers, each a real Stripe subscription:

| Credits/mo | Price |
|---|---|
| 100 | $1.99 |
| 200 | $3.90 |
| 400 | $7.64 |
| 800 | $14.96 |
| 1200 | $21.49 |

Subscribers sign up via a backend-created Stripe Checkout Session, manage cancellation/payment/invoices via the Stripe Customer Portal, and switch tiers via a direct backend call (no Stripe redirect). Stripe is the source of truth for tier definitions — no `STRIPE_PRICE_*` env vars read at runtime, no admin sync button; a webhook-driven sync keeps a local catalog current automatically.

There are no existing subscribers to migrate — this is a clean cutover, no backfill.

## Data model

([full discussion](https://github.com/simpel/camic-health/issues/82))

```prisma
model PriceTier {
  id              String   @id @default(cuid())
  stripePriceId   String   @unique
  stripeProductId String
  name            String
  description     String?
  unitAmountCents Int
  currency        String
  credits         Int
  active          Boolean  @default(true)
  lastSyncedAt    DateTime @default(now())
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  subscriptions Subscription[]

  @@map("price_tier")
}

model BillingAccount {
  id               String   @id @default(cuid())
  profileId        String   @unique
  profile          Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  stripeCustomerId String   @unique
  creditsBalance   Int      @default(0)
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
  // overageOptIn / overageCapCents removed (soft-cap model retired)

  @@map("billing_account")
}

model Subscription {
  id                 String    @id
  profileId          String    @unique
  profile            Profile   @relation(fields: [profileId], references: [id], onDelete: Cascade)
  status             String
  tierId             String
  tier               PriceTier @relation(fields: [tierId], references: [id])
  currentPeriodStart DateTime
  currentPeriodEnd   DateTime
  cancelAtPeriodEnd  Boolean   @default(false)
  stripeCreatedAt    DateTime?
  createdAt          DateTime  @default(now())
  updatedAt          DateTime  @updatedAt

  @@index([status])
  @@index([tierId])
}

model CreditTransaction {
  id           String   @id @default(cuid())
  profileId    String
  profile      Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  type         String   // "grant" | "renewal_topup" | "upgrade_grant" | "debit" | "adjustment"
  amount       Int      // signed: positive = credit, negative = debit
  balanceAfter Int      // BillingAccount.creditsBalance snapshot right after this row
  note         String?  // e.g. Stripe event id, admin reason
  createdAt    DateTime @default(now())

  @@index([profileId, createdAt])
  @@map("credit_transaction")
}
```

`Profile` gains a `creditTransactions CreditTransaction[]` back-relation.

**`FreePaidTier` is removed entirely** — not migrated, not adapted. Comps (free access grants) are a real Stripe subscription with a 100%-off forever coupon, flowing through the exact same webhook/credits machinery as any paying subscriber — no separate entitlement branch, no synthetic comped-period window. This is a deliberate deviation from `packages/billing/CLAUDE.md`'s current documented `isAdmin`/`FreePaidTier` split.

**Credits-per-tier source:** a `credits` key in each Stripe Price's metadata, read by the catalog sync. Stripe stays the single source of truth for a tier's full definition (price, name, description, credits).

**Migration ordering note:** `PriceTier` rows must exist (via the one-time bootstrap script, below) before `Subscription.tierId` has anything to reference.

## Stripe price/tier catalog sync

([full discussion](https://github.com/simpel/camic-health/issues/90))

**Webhook-driven, not a manual admin button** (this reverses the plan's original framing — explicit call was "if this can be done only with webhooks that's what we should do"):

- Listen for `price.created`, `price.updated`, `product.created`, `product.updated` (and `price.deleted`/`product.deleted` defensively). Each event upserts/soft-deactivates the corresponding `PriceTier` row. Reuses the `StripeWebhookEvent` claim/complete idempotency ledger unchanged.
- **Filter:** only Products carrying a metadata tag (e.g. `app_tier: "true"`) are synced. A `price.*`/`product.*` event for an untagged product is ignored.
- **Missing `credits` metadata:** the price is skipped (not upserted, not overwritten with garbage) and a warning logged — matches this repo's existing "log and leave alone" pattern.
- **Reconciliation:** an archived/deactivated Price or Product (`active: false`, or an actual `*.deleted` event) sets `PriceTier.active = false` — never a hard delete. A `Subscription` referencing a deactivated tier keeps working; only new Checkout Sessions filter to `active: true`.
- **Bootstrap is separate, one-time:** webhooks aren't retroactive for Products/Prices that already existed before the endpoint was registered, so the initial catalog population is a one-off script listing the five `STRIPE_PRICE_*` prices directly via the API. After that, the env vars are never read again.

## Backend endpoints

([full discussion](https://github.com/simpel/camic-health/issues/86)) — **three endpoints, not two**, because a Stripe Checkout Session can only create a *new* subscription, never modify an existing one in place.

### 1. Create Checkout Session (signup only)

For a profile with no active subscription.

- `stripe.checkout.sessions.create({ mode: "subscription", line_items: [{ price: tier.stripePriceId, quantity: 1 }], customer: billingAccount?.stripeCustomerId, customer_email: <fallback>, metadata: { profileId }, subscription_data: { metadata: { profileId } }, success_url: "<APP_URL>/checkout/return?session_id={CHECKOUT_SESSION_ID}&returnPath=<encoded returnPath>", cancel_url: "<APP_URL><returnPath>" })`.
- **Attribution: real `metadata.profileId`**, on both the session and (via `subscription_data.metadata`) the resulting subscription — replacing the Payment-Link-era base64url `client_reference_id` scheme entirely, since that existed only to work around a Payment Link having no server-side session-creation call to stamp anything onto.
- Reuse an existing `BillingAccount.stripeCustomerId` if one exists (re-subscribing after cancellation), so Stripe doesn't create a duplicate Customer.

### 2. Switch tier (existing subscriber)

Direct backend call, no Stripe redirect: `stripe.subscriptions.update(subscriptionId, { items: [{ id: currentItemId, price: newTier.stripePriceId }], proration_behavior: "create_prorations" })` for an upgrade, or the period-end-scheduled form for a downgrade.

**Does not write credits itself** — the actual `creditsBalance` mutation happens asynchronously via the `customer.subscription.updated` webhook, the same single code path for a Portal-initiated change, a redelivery, or this endpoint. Avoids a race between an optimistic write and the webhook's authoritative one.

### 3. Customer Portal session

`stripe.billingPortal.sessions.create({ customer: stripeCustomerId, return_url: <originating page> })`. **Scoped to cancel + payment method + invoice history only** — plan-switching is disabled in the Portal's own configuration, since endpoint #2 already covers it with a nicer in-app UI.

## Webhook handler design

([full discussion](https://github.com/simpel/camic-health/issues/85)) — **three events, not four**: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`. `invoice.paid` is dropped as redundant — credit grants key off the event confirming subscription/tier state (matching how this repo already gates access on `Subscription.status`, never on invoice events), and any state change `invoice.paid` implies also fires `customer.subscription.updated`.

### `checkout.session.completed` — signup

1. Attribute the session via `metadata.profileId`.
2. Re-fetch the subscription, resolve `tierId` from the price via `PriceTier`.
3. Upsert `Subscription`.
4. Grant initial credits: `creditsBalance = tier.credits`, log `CreditTransaction(type: "grant")`.

### `customer.subscription.updated` — the workhorse

Fires on tier switches, period rollover, reactivation, and status transitions alike. The handler diffs against what's on file **before** overwriting to derive what happened:

1. Re-fetch the subscription; apply the existing `stripeCreatedAt` stale-subject guard, unchanged.
2. Compare pre-update `tierId` and `currentPeriodStart` against the incoming values.
3. Upsert `Subscription`.
4. **Unified credits rule:** if **either** `tierId` changed **or** the period rolled over, set `creditsBalance = <new active tier>.credits` — always a *set*, never additive. This single rule covers renewal, immediate upgrade, and downgrade-activating-at-renewal. Log `CreditTransaction.type` as `"upgrade_grant"` (tier changed, period didn't roll) or `"renewal_topup"` (period rolled, regardless of whether tier also changed). Neither changing → no credit write.
5. This "set, not increment" design is naturally idempotent on redelivery.

### `customer.subscription.deleted` — cancellation finalized

1. Sync `Subscription.status = "canceled"`.
2. **Leave `creditsBalance` untouched** — access is already cut off by the entitlements gate (below); zeroing would be an extra write for an already-unreachable state, and avoids a stale-zero-then-regrant race on resubscribe.

### Reused unchanged

`StripeWebhookEvent` claim/complete idempotency ledger, stale-payload re-fetch discipline, `stripeCreatedAt` stale-subject guard — all documented in `packages/billing/CLAUDE.md`.

## Monthly renewal semantics

([full discussion](https://github.com/simpel/camic-health/issues/83))

**Top-up, not rollover.** Renewal sets `creditsBalance` to exactly the active tier's credit amount — unused credits are lost, no cap needed since nothing accrues. Top-up **clobbers** any mid-cycle admin/goodwill `CreditTransaction` adjustment (an admin grant is a one-period bonus, not a permanent floor).

**`past_due` renewals need no special case.** Stripe freezes `current_period_start`/`current_period_end` while a renewal invoice is failing — the period only advances once the invoice is actually paid, at which point status is back to `active`. The webhook's period-rollover-triggers-topup rule therefore never fires during a `past_due` window.

## Tier upgrade/downgrade + proration

([full discussion](https://github.com/simpel/camic-health/issues/84))

- **Upgrade: immediate.** Full new-tier credits granted right away (same flat rule as renewal, no pro-rating). Stripe's default proration (`proration_behavior: 'create_prorations'`) is accepted as-is for the dollar amount charged.
- **Downgrade: scheduled for period end.** No special credits rule — when it activates, it coincides with that cycle's renewal, so it's just the renewal top-up rule landing on the lower tier.

## Entitlements rewrite

([full discussion](https://github.com/simpel/camic-health/issues/88))

- **Credit unit:** 1 credit = a fixed micro-USD amount of provider cost (one global conversion constant, independent of what each tier charges per credit). Directly replaces `INCLUDED_USAGE_MICRO_USD`.
- **Debit:** atomic conditional decrement, not a transaction/lock:
  ```sql
  UPDATE billing_account
  SET creditsBalance = creditsBalance - :cost
  WHERE profileId = :id AND creditsBalance >= :cost
  ```
  Rows-affected `0` means insufficient balance — block, don't debit.
- **Zero balance:** hard block, reusing the existing `UsageLimitError` mechanism.
- **Gating requires both paid status AND balance** — not balance alone. Since cancellation deliberately leaves `creditsBalance` untouched, `canUseLlm` must check `Subscription.status ∈ PAID_STATUSES` **and** `creditsBalance > 0`.
- `getEntitlements` reads `BillingAccount.creditsBalance` directly — no more `LlmUsage` aggregation on this path.

## Upgrade page UI

([full discussion](https://github.com/simpel/camic-health/issues/91), prototype on branch `prototype/upgrade-tiers-ui`)

Single card, dropdown tier picker (price/credits/features update live on selection), full-width primary Upgrade button, feature checklist below headed by `"<credits> credits / month"`. Three variants were prototyped (card+dropdown, comparison row, compact list) — card+dropdown was picked. Build against the real `PriceTier` catalog, not the prototype's mock data.

## Upgrade entry points + return-to-origin flow

([full discussion](https://github.com/simpel/camic-health/issues/92))

- There's already exactly one Upgrade CTA component (`UpgradeButton`), rendered from 9 places, all already threading a `returnPath` prop — nothing to hunt down and repoint.
- **New canonical route: `/upgrade?returnPath=<path>`**, distinct from the public `/pricing` marketing page.
- `UpgradeButton` simplifies to a plain link to `/upgrade?returnPath=...` — the auth-branching (anonymous → `/sign-in`) and the paid-vs-unpaid branching (Checkout vs. direct switch-tier call) move into `/upgrade` itself.
- **`/checkout/return` is reused as-is**, not reinvented — it already does exactly the right thing (reconcile, then redirect to `returnPath` with `?upgraded=1`). Only its inputs change: `returnPath` arrives as a real query param on `success_url` instead of being decoded out of `client_reference_id`, and profile attribution comes from `session.metadata.profileId` directly.
- The switch-tier path (existing subscriber) mirrors the same destination convention without the Stripe round-trip: call the endpoint, then redirect to `returnPath?upgraded=1` immediately.

## Local test plan

([full discussion](https://github.com/simpel/camic-health/issues/89))

**Real API calls against the five actual test-mode prices**, `stripe listen` for relaying only — not `stripe trigger`'s generic fixtures, which wouldn't exercise our `credits`/`app_tier` metadata or real price ids.

10 scenarios: bootstrap, catalog sync, signup, immediate upgrade, scheduled downgrade (asserting *nothing* changes until period end), renewal (incl. downgrade activation), cancel (asserting balance is untouched), entitlements gate (paid-status-AND-balance), zero balance, failed payment/`past_due`.

4 of these (scheduled-downgrade-unchanged, cancel-leaves-balance, gate-requires-both-checks, zero-balance-blocks) become automated vitest tests, following this repo's convention of naming the bug each guards against. The Stripe-flow scenarios are a manual pre-deploy runbook, not automated.

## Out of scope

- **Migrating existing subscribers** — there are none; clean cutover, no backfill.

## Open items

None. Every question raised while charting this map was resolved during the session.

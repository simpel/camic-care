# Stripe Dashboard setup for credits-based billing

Manual, out-of-band steps needed before PR #93 (docs/plans/credits-billing-migration.md
+ the free-tier follow-up) works end-to-end. None of this can be done from
code — do it once per Stripe mode (**sandbox/test and live are separate**,
repeat the whole thing twice).

## 1. Create the 6 Products/Prices

Five paid tiers plus the new free tier. For **each** one:

1. Dashboard → Product catalog → **+ Add product**.
2. Set the product name (e.g. "100 credits/mo", "Free").
3. Pricing: **Recurring**, **Monthly**.
4. Unit price per the table below (the $0 row: enter `0.00` — Stripe allows a
   zero-amount recurring Price).
5. On the **Product**, add metadata:
   - `app_tier` = `true` — the catalog sync (`packages/billing/src/catalog-sync.ts`)
     only processes Products carrying this exact tag; anything untagged is
     ignored.
6. On the **Price** (not the product), add metadata:
   - `credits` = the integer in the table below. Read by `catalog-sync.ts`'s
     `parseCredits` — must be a positive integer or the price is skipped
     with a warning, never silently upserted with garbage.

| Tier | Price/mo | `credits` metadata |
|---|---|---|
| Free | $0.00 | `20` |
| Starter | $1.99 | `100` |
| — | $3.90 | `200` |
| — | $7.64 | `400` |
| — | $14.96 | `800` |
| — | $21.49 | `1200` |

7. After creating each Price, copy its Price id (`price_...`).

## 2. Set the six `STRIPE_PRICE_*` env vars

In Vercel (or wherever the app's env is configured), per environment (sandbox
mode → Preview/Development, live mode → Production — matches the existing
Stripe-integration split documented in `packages/billing/CLAUDE.md`):

```
STRIPE_PRICE_FREE=price_...   # the $0/20-credit tier
STRIPE_PRICE_100=price_...
STRIPE_PRICE_200=price_...
STRIPE_PRICE_400=price_...
STRIPE_PRICE_800=price_...
STRIPE_PRICE_1200=price_...
```

These are only read once, by the bootstrap script below — not on the runtime
request path.

## 3. Run the one-time bootstrap script

```
pnpm --filter @repo/billing bootstrap-price-tiers
```

Requires `STRIPE_SECRET_KEY` and `DATABASE_URL` for the target environment.
Seeds a `PriceTier` row per configured price by calling the Stripe API
directly (webhooks aren't retroactive — a Price created before the webhook
endpoint existed never fires an event). After this runs once, Stripe stays
the source of truth going forward via the `price.*`/`product.*` webhook sync
alone (`packages/billing/src/catalog-sync.ts`) — the env vars above are never
read again.

## 4. Register the webhook endpoint (if not already done by the Stripe integration)

Confirm the Stripe integration's webhook endpoint (Vercel project → Settings
→ Integrations → Stripe) is subscribed to, at minimum:

- `checkout.session.completed`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `price.created`, `price.updated`, `price.deleted`
- `product.created`, `product.updated`, `product.deleted`

The last five are what keeps the `PriceTier` catalog current after step 3 —
without them, a price change in the Dashboard never reaches the app.

## 5. Set a Customer Portal `business_profile` default

Dashboard → Settings → Billing → **Customer portal** → **Business
information**. Fill in at minimum a headline and links to your privacy
policy + terms of service, then save as the account's default Portal
configuration.

**Why this blocks something:** `createPortalSession`
(`packages/billing/src/checkout.ts`) tries to create/reuse a *scoped* Portal
configuration (cancel + payment method + invoice history only, no
plan-switching — see `getScopedPortalConfigurationId`). Stripe requires any
Portal Configuration to have a `business_profile` before it can be used to
create sessions, *unless* the account already has one set as its
account-level default. Until this step is done, `billingPortal.configurations.create`
fails, and `createPortalSession` falls back to an **unscoped** Portal session
(logged clearly as a warning) — meaning plan-switching would be available in
the Portal until this is fixed, duplicating `/api/billing/switch-tier`'s job.

## 6. Sanity check

After all of the above, in that Stripe mode:

- `pnpm --filter @repo/billing bootstrap-price-tiers` should report 6 tiers
  synced with no warnings.
- A test-mode signup through `/upgrade` should show all 6 tiers (including
  Free) in the dropdown.
- A Portal session (`/api/billing/portal`) should NOT show a plan-switching
  option.

See docs/plans/credits-billing-migration.md's "Local test plan" section for
the fuller manual test-mode runbook (10 scenarios) to run once this setup is
done.

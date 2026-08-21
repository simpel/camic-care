---
trigger: glob
glob: packages/billing/**
description: "@repo/billing Stripe client and webhook handling — the pinned apiVersion, claimed-vs-completed webhook idempotency, and why every Subscription write goes through sync.ts. Also loaded via packages/billing/AGENTS.md's import for Claude Code."
---

# @repo/billing — Stripe client & webhook handling

Events are treated as "something changed" signals, never as trustworthy
payloads. The claimed-vs-completed distinction below is the rule with the
worst failure mode in this package if it is undone.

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

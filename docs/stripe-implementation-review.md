# Stripe implementation review

> **Status: historical.** This review covers the original backend-created
> Checkout Session + Stripe usage-metering flow — since replaced twice: first
> by a flat $1.99/month Stripe Payment Link, then by the current five-tier
> credits model (a *different* backend-created Checkout Session; see
> `packages/billing/CLAUDE.md` for what's live today). The metering sections
> (the sweep loop, `meter-errors`, the overage cap) and the original Checkout
> Session findings no longer apply to the current code. The webhook
> idempotency flow and the comped-account period logic they fixed are still in
> place and still worth reading before touching either.
>
> One correction to the original review, marked inline below: **C2 was
> narrower than first reported.** The `defer` path was already correct; only
> the inline path dropped the promise. The rest stands as written.

Date: 2026-07-25
Scope: `packages/billing/*`, `apps/web/app/api/stripe/*`, `apps/web/app/you/billing/*`,
`packages/ai/src/run-llm.ts`, `apps/web/app/api/cron/reports/route.tsx`, the billing models in
`packages/db/prisma/schema.prisma`.

Method: read every Stripe touchpoint in the repo, then compared each against Stripe's own
guidance — [Design a subscriptions integration], [Subscription webhooks], [Recording usage],
[Set a Stripe API version], and the fixed-fee-plus-overage pricing model that this app
implements.

[Design a subscriptions integration]: https://docs.stripe.com/billing/subscriptions/design-an-integration
[Subscription webhooks]: https://docs.stripe.com/billing/subscriptions/webhooks
[Recording usage]: https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api
[Set a Stripe API version]: https://docs.stripe.com/sdks/set-version

---

## What the integration is

A single paid plan, sold as Stripe's **fixed fee + overage** model:

- a flat `$9/month` base price, plus
- a metered price on a `sum` billing meter (`therapy_usage_billing`) with a **graduated** tier
  schedule — first 2,000,000 tokens at `$0`, everything above at `$0.0005`/token
  (`$5`/M tokens).

Both prices ride on one subscription. Checkout is Stripe-hosted; subscription management is the
Stripe Billing Portal. Entitlements are read from a local `Subscription` mirror, never from the
Stripe API on the request path.

**This architecture is the right one.** It is exactly the shape Stripe documents for
"flat rate per month that includes a set number of tokens, additional usage charged at a rate per
token", and the choice to keep the free allowance *inside the Stripe price* (a `$0` first tier)
rather than subtracting it in application code is the correct call — it means Stripe's invoice and
your app agree on the allowance by construction, instead of by two implementations that can drift.

Other things that are already right, and are the parts people usually get wrong:

- **Raw body is read before anything else** in the webhook, and signature verification uses
  `constructEventAsync` (`apps/web/app/api/stripe/webhook/route.ts:105-120`). Correct, and the
  async variant is the right choice for Web Crypto runtimes.
- **Webhook payloads are treated as notifications, not as data.** Every handler re-fetches the
  subscription from the API (`webhook/route.ts:66`) instead of trusting `event.data.object`. This
  is Stripe's recommended defence against out-of-order delivery, and it is applied consistently.
- **Meter events carry a stable `identifier`** (the `LlmUsage` row id, `meter.ts:33`). This makes
  the retry path idempotent at Stripe's end — a report that succeeds but fails to mark the row
  locally is deduped on the next attempt rather than double-billed. Correct and deliberate.
- **Billing period is read from the subscription item**, not the subscription
  (`webhook/route.ts:87-88`), which is the post-`2025-03-31.basil` shape. Likewise
  `invoice.parent.subscription_details.subscription` (`webhook/route.ts:34`). The code is current.
- **Entitlement reads never call Stripe** (`entitlements.ts:60-113`), so the LLM gate costs one
  set of DB reads. Right call for a check on every request.
- **One sanctioned model-call path** (`run-llm.ts`) that no feature may bypass. This is the single
  most valuable structural decision here: metering cannot be forgotten at a call site because
  there are no call sites.
- `PAID_STATUSES` gives `past_due` a grace period while correctly excluding `incomplete`,
  `incomplete_expired` and `unpaid`.

The findings below are, with two exceptions, not architectural. They are failure-path and
lifecycle gaps in an otherwise well-shaped integration.

---

## Critical

### C1. The usage sweep is a poison-pill queue — one bad row stops all billing

`packages/billing/src/meter.ts:67-69`

```ts
for (const row of rows) {
  await reportUsageToStripe(row.id);   // no try/catch
}
```

`reportUsageToStripe` throws on any Stripe API error. The loop has no error handling, and rows are
selected `orderBy: { createdAt: "asc" }`. So the *oldest* unreported row is attempted first, and if
it can never succeed, it throws every run and **no row behind it is ever reported again**.

This is not hypothetical, because there is a guaranteed way to produce a permanently-failing row.
Stripe rejects meter events whose timestamp is more than **35 days in the past**
(`timestamp_too_far_in_past`). Any row that stays unreported for 35 days — for any reason, e.g. the
customer had no `BillingAccount` at the time of a transient failure, or a deploy window — becomes
permanently unreportable. From that moment the sweep is dead, silently, and all metered revenue
after it is lost. The only symptom is a log line.

Fix: wrap each row, count failures, and give rows a terminal state (an attempt counter or an
`unreportableAt` column) so a dead row is skipped rather than blocking the queue.

```ts
for (const row of rows) {
  try {
    await reportUsageToStripe(row.id);
  } catch (err) {
    console.error(`[usage-sweep] failed to report ${row.id}`, err);
    failed += 1;
  }
}
```

### C2. Meter reporting is fire-and-forget on the inline path — usage is dropped on serverless

`packages/ai/src/run-llm.ts:69-74`

```ts
const report = () => reportUsageToStripe(row.id).catch(console.error);
if (args.defer) {
  args.defer(async () => report());
} else {
  report();                            // not awaited
}
```

> **Correction to the original review.** This was first reported as broken on *both* branches. It
> isn't. `async () => report()` returns a promise that **adopts** `report()`'s promise — an async
> function returning a promise waits for it to settle — so `after(task)` did wait correctly. The
> `defer` path was fine. Verified by reverting the fix and watching only the inline test fail.

The bug is the `else`. A bare `report();` means the meter call is merely *started* before
`recordUsage` returns; on serverless the instance can be frozen before it completes, and the event
is silently lost. Nothing keeps it alive, because `defer` is exactly the mechanism that would have.

The caller that takes this path is the reports cron (`cron/reports/route.tsx:229-233`), whose
comment claims the call "just fires inline". It does not — the cron can return its JSON response
with the meter call still outstanding.

So the leak is narrower than "the primary path", but it is real and it is on the path with no other
safety: those events fall through to the sweep, which C1 shows can be permanently wedged. The two
findings still compound.

Fix:

```ts
if (args.defer) {
  args.defer(report);      // equivalent to before, but says what it means
} else {
  await report();          // the actual fix
}
```

(`report` is `try/catch`-guarded internally, so `await`ing it cannot fail the user-facing call.)

### C3. Webhook marks events processed *before* doing the work, then swallows failures

`apps/web/app/api/stripe/webhook/route.ts:128-152`

The event id is inserted into `stripe_webhook_event` first, then `syncSubscription` runs inside a
`try` whose `catch` logs and returns `200`. The comment is explicit about the intent — don't make
Stripe retry forever.

The cost of that trade is not bounded the way the comment assumes. **Any** failure is permanent:
a transient Stripe 500, a DB connection blip during a Neon scale-to-zero wake, a deploy restart
mid-handler. When it happens on `customer.subscription.deleted`, a cancelled user keeps paid access
indefinitely. When it happens on `customer.subscription.created`, a paying customer never gets
access and support has to fix it by hand. There is no retry, no alert, and no reconciliation job —
the only record is a `console.error`.

Stripe does not retry "forever": it retries with exponential backoff for up to 3 days and then
gives up, which is precisely the bounded safety net this code is refusing.

Fix: make the idempotency record reflect *completed* work, and let Stripe retry the rest.

```ts
// claim the event (unique id) — duplicate ⇒ 200 immediately
// ...do the work...
// on failure: delete the claim row and return 500 so Stripe redelivers
```

Or keep the claim-first shape but add a `completedAt` column, return `500` on failure, and treat
a claimed-but-incomplete row as re-processable. Either way, distinguish "we handled it" from "we
saw it".

### C4. `FreePaidTier` grants uncapped LLM spend

`packages/billing/src/entitlements.ts:80-99`

`paid` is true for a `FreePaidTier` holder, but `periodStart`/`periodEnd` come only from
`Subscription` and are therefore `null`. The usage aggregate is guarded by
`if (paid && periodStart && periodEnd)`, so `usedTokens` stays `0`, `remainingTokens` stays at the
full 2M, and `canUseLlm` is permanently true.

A comped account has no token ceiling at all. That is a direct, unbounded cost exposure with no
alert on it, and it applies to whoever is in that table today.

Fix: give grant holders a synthetic period (e.g. rolling calendar month from `FreePaidTier.createdAt`)
and run the same aggregate against it, so "free" means "free up to the same 2M", not "unmetered".

---

## High

### H1. Nothing prevents a user from opening a second subscription

`apps/web/app/api/stripe/checkout/route.ts:41-76`

The route checks auth and anonymity, then creates a Checkout Session unconditionally. It never asks
whether this profile already has an `active`/`trialing`/`past_due` subscription. A user who opens
`/pricing` in two tabs, or comes back to a stale tab and clicks Upgrade again, gets a second live
subscription on the same customer and is billed twice.

The webhook then makes it worse rather than better: `prisma.subscription.upsert({ where: { profileId } })`
(`webhook/route.ts:80`) means the second subscription overwrites the first in the mirror, so the app
shows one subscription while Stripe bills two. This is the classic duplicate-subscription support
ticket, and it is invisible from inside the product.

Fix: guard the route — if `getEntitlements(userId).paid` and a real `Subscription` row exists,
return the portal URL instead of a new Checkout Session.

### H2. Stale webhook events can clobber a newer subscription

`apps/web/app/api/stripe/webhook/route.ts:80-99`

The mirror is keyed by `profileId`, one row per profile, with the Stripe subscription id in the
primary key column and rewritten on every update.

Sequence: user cancels (`sub_A` → `canceled`), resubscribes a week later (`sub_B` → `active`), and a
delayed or redelivered `customer.subscription.updated` for `sub_A` arrives. The handler re-fetches
`sub_A` (correctly — but `sub_A` is genuinely still `canceled`), resolves the same `profileId`, and
overwrites the row with `sub_A`'s canceled state. The paying customer loses access.

Re-fetching from the API protects against *stale payloads*; it does not protect against *stale
subjects*. Fix: before writing, skip the update if the stored row holds a different subscription id
whose period is newer — or key `Subscription` by the Stripe subscription id with `profileId` as a
plain indexed column, and derive "the current subscription" as the newest non-terminal row.

### H3. No handling of meter-event errors

Stripe validates meter events asynchronously and reports failures through
`v1.billing.meter.error_report_triggered` and `v1.billing.meter.no_meter_found`. Neither is handled,
and there is no `billing_meter_invalid_events` reconciliation.

The consequence is that `stripe.billing.meterEvents.create()` returning `200` is being treated as
"billed", when it only means "accepted for validation". If the customer mapping is wrong, the meter
is renamed, or a value is malformed, every event silently vanishes and the local rows are marked
`reportedToStripeAt` — so the sweep won't find them either. Revenue disappears with no signal
anywhere in the system.

Fix: subscribe to both events and alert on them. This is cheap and it is the only way to learn that
metering has broken.

### H4. No VAT / tax handling on Checkout

`apps/web/app/api/stripe/checkout/route.ts:61-74` sets no `automatic_tax`, no `tax_id_collection`,
no `customer_update`, and collects no billing address. Currency is hard-coded USD
(`stripe-setup.ts:90-96`).

For a business selling digital services to EU consumers, VAT is charged at the *customer's* rate
and is a legal obligation, not an optimization. Without `automatic_tax: { enabled: true }` the `$9`
is booked as the full amount with no tax line, which means the VAT owed comes out of margin and the
invoices are not compliant records.

Fix:

```ts
automatic_tax: { enabled: true },
tax_id_collection: { enabled: true },
customer_update: { address: "auto", name: "auto" },
billing_address_collection: "required",
```

plus Stripe Tax enabled on the account and a registration for the relevant jurisdictions. Worth
confirming with whoever handles the company's accounting before shipping — but the current state is
almost certainly wrong.

### H5. Usage is reported at most once a day, with a hard cap of 100 rows

The sweep is not on its own schedule. It is a tail call at the end of the daily reports cron
(`cron/reports/route.tsx:349`, `vercel.json` `0 6 * * *`), with `SWEEP_LIMIT = 100`.

Three separate problems:

1. **Throughput.** 100 rows/day is the ceiling on recovery. If a bad day leaves 500 rows unreported,
   the backlog grows permanently — and rows aging past 35 days become C1's poison pill.
2. **Timing vs. invoice finalization.** Subscriptions renew at their own anchor, not at 06:00 UTC.
   Usage swept after an invoice finalizes is not on that invoice.
3. **Coupling.** If the reports cron exits early on its time budget
   (`TIME_BUDGET_MS`, `route.tsx:331-347`) or throws, the sweep never runs at all. Billing
   correctness is downstream of an email feature's success.

`.env.example:56-58` already describes "the usage-sweep ... cron" as if it were a separate route. It
isn't one. Fix: give it its own route and schedule, decoupled from reports, and loop until
drained rather than taking a single capped page. (Hourly would suit it, but the current plan only
allows daily crons — hence the batch-draining loop, and the note in the route about invoice timing
being mitigated rather than solved.)

---

## Medium

### M1. `apiVersion` is not pinned

`packages/billing/src/stripe.ts:16` — `new Stripe(secretKey)` with no options.

To be precise about the risk: since stripe-node v12 an omitted `apiVersion` means the SDK uses the
API version current *at the time that SDK version was released*, not the account default. So today,
on `stripe@20.4.1`, this is correct at runtime and the Basil-shaped field access in the webhook
works.

The problem is that the API version then becomes an *implicit function of the lockfile*. A routine
`pnpm update stripe` silently moves the wire version, and this codebase reads two fields that have
already moved once — `item.current_period_start` (moved off the subscription in `2025-03-31.basil`)
and `invoice.parent.subscription_details.subscription`. A version bump that moves either produces
`new Date(NaN)` into a Prisma `DateTime`, at runtime, in the webhook.

Fix: pin it explicitly and treat bumping it as a deliberate change.

```ts
stripeSingleton = new Stripe(secretKey, {
  apiVersion: "2026-06-24.dahlia",  // pin; bump deliberately with a changelog read
  appInfo: { name: "therapy", url: "https://…" },
  maxNetworkRetries: 2,
});
```

`maxNetworkRetries` is worth setting too — the default is 1, and Stripe adds idempotency keys to
retried requests automatically, so raising it is safe and directly reduces C1/C2 pressure.

### M2. Missing subscription lifecycle events

Handled: `checkout.session.completed`, `customer.subscription.{created,updated,deleted}`,
`invoice.payment_failed`.

Not handled, from Stripe's recommended set:

- `customer.subscription.paused` / `.resumed` — a paused subscription reports status `paused`,
  which is not in `PAID_STATUSES`, so access is revoked; but nothing resyncs on resume until some
  other event happens to fire.
- `invoice.paid` — the canonical "payment succeeded, extend access" signal. Currently recovery from
  `past_due` depends on an incidental `customer.subscription.updated`.
- `customer.subscription.trial_will_end` — no trials today, but this is the hook if one is added.
- `invoice.payment_action_required` — SCA is mandatory in the EU; today a customer stuck on 3DS gets
  no prompt from the app at all.

Also worth noting: **which events the endpoint is subscribed to lives only in the Stripe/Vercel
dashboard.** The `SUBSCRIPTION_SYNC_EVENTS` set in code is the *handled* set, not the *delivered*
set, and nothing reconciles the two. Adding a case here does nothing until someone also ticks a box
in a dashboard, and there is no test or comment that will catch the omission.

### M3. `success_url` carries no session id, and there is no post-checkout reconciliation

`checkout/route.ts:69` — `?checkout=success` only. The billing page compensates with copy telling
the user to refresh (`you/billing/page.tsx:176-181`).

Stripe's pattern is `?session_id={CHECKOUT_SESSION_ID}`, then retrieve the session server-side on
return and sync from it. That turns the "wait a few seconds and refresh" UX into a correct one, and
it doubles as a webhook-independent recovery path for the case where the webhook was dropped —
which, given C3, is a case that currently has no recovery at all.

### M4. `INCLUDED_TOKENS_PER_PERIOD` can silently desync from the Stripe price

`plans.ts:9` defines 2,000,000; `stripe-setup.ts:127` bakes the same number into the graduated
tier's `up_to`.

But `findOrCreateMeteredPrice` short-circuits on `lookup_key` (`stripe-setup.ts:107-115`), and Stripe
prices are immutable. Change the constant, re-run setup, and the script cheerfully reports "using
existing metered price" while the app now enforces a different allowance than the invoice does. The
resulting bug — customers billed for overage the app told them was included — is the kind that gets
found by a customer.

Fix: have the script *verify* the existing price's tiers against the constant and fail loudly on
mismatch, rather than assuming a matching lookup key means a matching price.

### M5. Race in `findOrCreateBillingAccount` leaks Stripe customers

`checkout/route.ts:19-38`. The P2002 recovery is correct and the comment is honest about the
orphaned customer. It is still avoidable: pass an idempotency key so concurrent requests converge on
one customer instead of creating two.

```ts
await stripe.customers.create(
  { email, metadata: { profileId } },
  { idempotencyKey: `customer:${profileId}` },
);
```

Orphaned customers aren't harmless forever — they clutter the dashboard, they can receive a second
subscription (see H1), and they make `stripeCustomerId`-based lookups ambiguous during support.

### M6. Local usage window and Stripe's meter window can diverge

`entitlements.ts:87-96` sums `LlmUsage` over the **base** item's period (`pickBaseItem`,
`webhook/route.ts:43-46`). Stripe's graduated tier resets on the **metered** item's period. These
coincide today, but a plan change, proration, or any billing-cycle edit can separate them, at which
point the app's "remaining tokens" and Stripe's free tier disagree — in either direction.

Low probability, but the failure is a billing discrepancy, so it's worth a comment at minimum
recording that the two are assumed identical.

---

## Low

- **`stripe_webhook_event` grows without bound** (`schema.prisma:444-450`). It is pure append. Add a
  retention job — anything older than ~30 days is past Stripe's retry horizon and cannot be needed.
- **Portal route doesn't reject anonymous sessions** (`portal/route.ts:12-24`) while checkout does
  (`checkout/route.ts:46`). Inconsistent; harmless today only because an anonymous user cannot have
  a `BillingAccount`.
- **Missing webhook secret returns 400** (`webhook/route.ts:111`). A configuration fault is a `500`.
  As a `400` it reads to Stripe as a permanently bad request and looks like a client error in the
  dashboard, hiding a deployment problem.
- **`findOrCreateProduct` matches on product name** across the first 100 active products
  (`stripe-setup.ts:67-71`). Rename the product in the dashboard and the next run creates a
  duplicate. Prefer a stable lookup — metadata key or a pinned product id.
- **No usage alerts.** Stripe's `billing.alert.triggered` would let the app warn users approaching
  the 2M allowance rather than cutting them off at it. Currently a user's first signal that they hit
  the limit is a feature refusing to work.
- **`overageOptIn` is app-side only** (`you/billing/actions.ts:18-40`). This is a defensible design
  — documented in the comment, and the metered price simply stops accruing — but it means a user who
  opts out *after* passing 2M still owes for what they already spent. Confirm the billing page copy
  says that; today it reads as "off = no overage".

---

## Testing

*(At review time: no tests existed anywhere in the repository. The suite described below was
written as part of the fixes — 73 tests across `@repo/billing`, `@repo/ai` and the web route
handlers.)*

For a billing integration this was the highest-leverage gap after the critical findings, because
every issue above lives in a failure path that manual QA does not exercise. Each fix has a test
that fails against the original code:

| Test | Guards |
|------|--------|
| `meter.test.ts` — "keeps reporting the remaining rows when one row fails hard" | **C1** |
| `run-llm.test.ts` — "awaits the report inline when no `defer` is supplied" | **C2** |
| `route.test.ts` (webhook) — "returns 5xx and leaves the event incomplete when the sync throws", "retries a claimed-but-incomplete event" | **C3** |
| `entitlements.test.ts` — "is capped at the same allowance rather than being unlimited" | **C4** |
| `route.test.ts` (checkout) — "refuses to start a second checkout for an existing subscriber" | **H1** |
| `sync.test.ts` — "ignores an event for a subscription the profile has already replaced" | **H2** |

Each of these was verified by reverting the corresponding fix and confirming the test goes red —
which is how the C2 correction above was found. `compedPeriod` also has a property test over a
year of grant dates, including month-ends, asserting the window always contains `now`.

The gap that remains: these are unit tests with a mocked Stripe and a mocked Prisma. They pin down
our logic, not our assumptions about Stripe's behaviour. An integration pass against a sandbox
account (`stripe trigger`, `stripe listen`) would be the natural next layer, particularly for the
meter-event validation path, where the whole risk is that Stripe accepts a call and rejects it
asynchronously.

---

## What was done

| Finding | Change |
|---------|--------|
| **C1** | Per-row `try`/`catch` in `sweepUnreportedUsage`, plus a terminal `unreportableAt` state and a `reportAttempts` budget. Rows past Stripe's 35-day backdating window are retired rather than retried forever. `reportUsageToStripe` now returns a `ReportOutcome` instead of throwing on a Stripe rejection. |
| **C2** | `await report()` on the inline path; `defer(report)` on the deferred one. |
| **C3** | `StripeWebhookEvent` gained `completedAt` + `attempts`. The handler claims an event before the work and stamps completion only after it succeeds; a failed sync returns 5xx so Stripe redelivers, and a redelivery takes over an incomplete claim. Terminal outcomes (unattributable, superseded) complete instead of looping. |
| **C4** | `compedPeriod()` synthesises a monthly window from the grant date, so `FreePaidTier` accounts are metered against the same allowance. `Entitlements.compedAccess` exposes it to the UI. |
| **H1** | Checkout 409s when the profile already has a subscription. |
| **H2** | `Subscription.stripeCreatedAt` records Stripe's creation time; a sync for a *different* subscription created earlier than the one on file is rejected as superseded. |
| **H3** | New `/api/stripe/meter-errors` thin-event endpoint for `v1.billing.meter.error_report_triggered` and `v1.billing.meter.no_meter_found`, with its own `STRIPE_METER_WEBHOOK_SECRET`. |
| **H4** | Stripe Tax wired up (`automatic_tax`, `tax_id_collection`, `billing_address_collection`, `customer_update`) behind `STRIPE_AUTOMATIC_TAX=true`. **Off by default — see below.** |
| **H5** | New `/api/cron/usage-sweep` on its own daily schedule; removed from the reports cron. Drains in cursor-paginated batches within a time budget instead of taking one capped page of 100, with `moreAvailable` reporting a non-drained backlog. (Sub-daily crons aren't available on the current plan, so the invoice-timing half of this finding is mitigated rather than closed — see the route's doc comment.) |
| **M1** | `apiVersion` pinned to `2026-02-25.clover`, typed against the SDK's `LatestApiVersion` so a dependency bump is a compile error. Added `maxNetworkRetries: 2` and `appInfo`. |
| **M2** | Added `customer.subscription.{paused,resumed,trial_will_end}`, `invoice.paid`, `invoice.payment_action_required`. |
| **M3** | `success_url` carries `{CHECKOUT_SESSION_ID}`; `/you/billing` reconciles from the session on return, which is also the recovery path for a dropped webhook. `client_reference_id` set. |
| **M4** | The setup script now *verifies* an existing price against the code's constants (allowance, rates, meter, interval) and fails loudly on mismatch instead of reporting success. Product lookup moved from name to stable metadata. |
| **M5** | Idempotency key on `customers.create`, so a race converges on one customer instead of orphaning one. |
| **M6** | Documented in `getEntitlements` — the base-item vs metered-item period assumption is now stated where it's relied on. |
| Low | Webhook log retention (`pruneWebhookEventLog`, completed rows >30d, keeping incomplete ones as evidence); anonymous guard on the portal route; 500 instead of 400 for a missing signing secret; overage copy now says already-incurred overage is still billed; overage toggle hidden for comped accounts (it had nothing to write to). |
| Tests | 73 across `@repo/billing`, `@repo/ai`, and the web route handlers. `pnpm test` runs with no database. |

Subscription writes were consolidated into `packages/billing/src/sync.ts`, shared by the webhook and
the checkout-return path, so the recovery path can't drift from the primary one.

## Still needs a decision

Two things are deliberately left inert, because they aren't mine to switch on:

1. **Stripe Tax (H4) is off by default.** Setting `automatic_tax` before Stripe Tax is enabled and
   registered on the account makes Checkout fail outright, so the code is gated behind
   `STRIPE_AUTOMATIC_TAX=true`. Enabling it needs the account configured and the registrations in
   place — a question for whoever handles the company's accounting. Until then the $9 is booked with
   no tax line.

2. **The meter-error endpoint needs a destination created.** `/api/stripe/meter-errors` does nothing
   until a *thin* event destination is created in Workbench pointing at it, subscribed to the two
   meter events, with its signing secret in `STRIPE_METER_WEBHOOK_SECRET`. The Vercel native
   integration doesn't manage this one.

Also worth knowing: the alerting for every failure path here is `console.error`, matching the rest of
the codebase. That's fine as long as something is actually watching Vercel's logs for
`[usage-sweep]`, `[stripe-meter-errors]`, and `[webhook-prune]`. If nothing is, these findings will
recur silently — a log nobody reads is not a safety net.

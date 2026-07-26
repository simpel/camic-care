# Stripe — what's left

Follow-ups from the implementation review (`docs/stripe-implementation-review.md`)
and the fixes in PR #62. **The code changes are merged.** What's left is almost
entirely **configuration in the Stripe and Vercel dashboards**, which no amount
of code can do for us.

Ordered by consequence. The first section is the part where shipping the code
without doing the config leaves a fix inert.

---

## 1. Blocking — the code is in place but does nothing until these are done

### 1.1 Enable Stripe Tax and set `STRIPE_AUTOMATIC_TAX=true`

The one with legal exposure, so it goes first. Checkout passes `automatic_tax`,
`tax_id_collection`, `billing_address_collection` and `customer_update` — but
only when `STRIPE_AUTOMATIC_TAX=true`, because setting them before Stripe Tax
is configured makes Checkout fail outright. So the code is complete and inert.

Selling digital services to EU consumers, VAT is charged at the **customer's**
local rate. While this is off, the $9 is booked with no tax line: the invoices
aren't compliant records, and any VAT owed comes out of margin rather than
being collected.

- [ ] Decide with whoever handles the company's accounting: which
      jurisdictions, and is OSS/MOSS registration in place?
- [ ] Stripe → **Settings → Tax**: enable Stripe Tax, set the origin address
      and the product tax category (digital services / SaaS).
- [ ] Add tax registrations for every jurisdiction being sold into.
- [ ] Set `STRIPE_AUTOMATIC_TAX=true` per Vercel environment — sandbox first.
- [ ] Run a sandbox checkout from an EU address and confirm a VAT line appears
      and the total is correct.
- [ ] Decide what happens to **existing** subscriptions: turning this on
      affects new checkouts. Existing subscriptions need
      `automatic_tax` enabling on the subscription itself to be taxed on
      renewal.

### 1.2 Subscribe the webhook endpoint to the new event types

The handler gained five event types. Handling an event in code does nothing
until the Stripe **event destination** is also subscribed to it — and vice
versa. Right now the new branches are unreachable.

The endpoint must be subscribed to exactly this set (from
`SUBSCRIPTION_SYNC_EVENTS` in `apps/web/app/api/stripe/webhook/route.ts`):

```
checkout.session.completed
customer.subscription.created
customer.subscription.updated
customer.subscription.deleted
customer.subscription.paused          ← new
customer.subscription.resumed         ← new
customer.subscription.trial_will_end  ← new
invoice.paid                          ← new
invoice.payment_failed
invoice.payment_action_required       ← new
```

- [ ] Check whether the Vercel native Stripe integration owns this endpoint's
      event list, or whether it's editable directly in Workbench. (Per
      `packages/billing/CLAUDE.md` the integration *can* register the endpoint
      itself; anything hand-set there may be overwritten on its next sync.)
- [ ] Add the five new events, **in sandbox first**, then live.
- [ ] Sanity-check with `stripe trigger customer.subscription.paused` against a
      preview deploy and confirm the local `Subscription.status` follows.

**Until this is done:** a paused subscription still silently revokes access
with nothing to restore it on resume, and recovery from `past_due` still
depends on an incidental `customer.subscription.updated` happening to arrive.

### 1.3 Create the thin event destination for meter errors

`/api/stripe/meter-errors` exists and is tested, but receives nothing until a
destination points at it. This is the **only** signal that Stripe is rejecting
our meter events — without it, usage is discarded silently and the local rows
are still marked reported, so the sweep won't catch it either.

- [ ] Workbench → **Webhooks** → **Add destination**, payload style **thin**.
- [ ] Subscribe to `v1.billing.meter.error_report_triggered` and
      `v1.billing.meter.no_meter_found`.
- [ ] Point it at `https://<domain>/api/stripe/meter-errors`.
- [ ] Put its signing secret in `STRIPE_METER_WEBHOOK_SECRET`, per Vercel
      environment. **This is a different secret from `STRIPE_WEBHOOK_SECRET`** —
      thin events get their own destination and their own secret.
- [ ] Repeat for sandbox and live.
- [ ] Verify with `stripe trigger v1.billing.meter.error_report_triggered`.

### 1.4 Verify the live Stripe catalog actually matches the code

`pnpm --filter @repo/billing setup:stripe` now *verifies* an existing price
against the constants in `src/plans.ts` instead of assuming a matching lookup
key means a matching price. That check has never been run against the real
catalog — it may well fail, which is exactly what it's for.

- [ ] Run against **sandbox** with that mode's `STRIPE_SECRET_KEY`.
- [ ] Run against **live**. It only reads unless something is missing.
- [ ] If it throws a mismatch: the included allowance the app enforces differs
      from what the invoice charges. Do not "fix" it by editing the constant to
      match — work out which is right first, then follow the instructions in
      the error (prices are immutable, so a genuine change means a new price
      plus migrating existing subscriptions).

### 1.5 Switch the meter and metered price over to AI-usage cost

The plan no longer sells tokens. It sells a budget of AI usage measured at what
the models cost us — `INCLUDED_USAGE_SHARE` (60%) of the $9 fee, so $5.40 —
and `LlmUsage.costMicroUsd` is what gets metered. See
`packages/billing/src/plans.ts` for the reasoning.

The code side is done and self-consistent, but **Stripe has the old objects**,
and the app now reports values in a different unit. Until this section is
finished, a live account meters micro-USD against a price whose free tier is
2,000,000 *tokens* — so the allowance would be exhausted at $2.00 of usage and
overage would bill at $5 per 1M micro-USD ($5 per $1 of usage, 3x intended).

Setup creates the new objects alongside the old ones rather than mutating them
(meter `therapy_usage_micro_usd`, price lookup key
`deep_analytics_metered_ai_usage`); nothing is destructive, but the swap is not
automatic.

- [ ] Run `setup:stripe` against **sandbox**, then **live**. It creates the new
      meter and metered price and prints their IDs.
- [ ] Update `STRIPE_PRICE_METERED` to the **new** price ID in every
      environment (Vercel: Production, Preview, Development). The base price is
      unchanged.
- [ ] Migrate existing subscriptions: each has a subscription *item* pointing at
      the old metered price. For every live subscription, update that item to
      the new price. Do this in the same window as the env var, or the app and
      the invoice disagree about the unit.
- [ ] Only after every subscription has moved: archive the old price
      (`deep_analytics_metered_llm_tokens`) so nothing can attach to it again.
      Leave the old meter — archiving it would drop the historical token
      aggregates that back already-issued invoices.
- [ ] Spot-check one customer's upcoming invoice: the metered line should show a
      quantity in micro-USD (e.g. ~1,200,000 for $1.20 of usage) at
      ~$0.0000017/unit, and $0 while under the included allowance.

If there are **no live subscriptions yet**, this collapses to: run
`setup:stripe`, update `STRIPE_PRICE_METERED`, archive the old price.

---

## 2. Should do — the fixes work, but nobody will notice when they don't

### 2.1 Point alerting at the failure logs

Every failure path added in PR #62 reports via `console.error`, matching the
rest of the codebase. That is only a safety net if something is watching. A log
nobody reads is not a safety net.

- [ ] Add a Vercel log drain or alert on these prefixes:
  - `[usage-sweep] stopped with work outstanding` — the sweep hit its row cap
    or time budget before draining. On a daily schedule that usage stays
    unreported for another **whole day**, and every day it slips brings it
    closer to Stripe's 35-day cutoff. Highest-priority of these.
  - `[usage-sweep]` (retired / still failing) — rows given up on, or failing
    repeatedly. **Means metered revenue is being lost.**
  - `[stripe-meter-errors]` — Stripe rejected meter events. Same.
  - `[webhook-prune]` — events claimed but never completed, now past Stripe's
    retry window. **Means some customer's subscription state is stale.**
  - `[stripe-webhook]` — `sync_failed`, or repeated retry attempts.
- [ ] Decide where those go (email, Slack, whatever's already in use).

### 2.2 Review the Billing Portal configuration

The portal is entirely dashboard-configured; no code covers what customers can
actually do there.

- [ ] Confirm what's enabled: cancel, update payment method, switch plan,
      invoice history.
- [ ] If plan switching is on, note that the app assumes a single plan — a
      customer switching to something unexpected would write an unfamiliar
      `priceId` into the mirror.
- [ ] Confirm cancellation behaviour matches the UI copy on `/you/billing`
      ("Cancels at the end of the current period").

### 2.3 Confirm Smart Retries / dunning is configured

`PAID_STATUSES` deliberately grants a grace period on `past_due`, which only
makes sense if Stripe is actually retrying and emailing the customer.

- [ ] Billing → Revenue recovery → Retries: confirm Smart Retries is on.
- [ ] Confirm failed-payment customer emails are enabled.

### 2.4 Account-level Stripe settings

None of this is code, and none of it was touched by the review — but it's all
customer-facing, and it's the sort of thing that's noticed only after the first
real customer hits it. Worth walking once, per mode.

- [ ] **Payment methods** (Settings → Payment methods). Checkout only ever
      offers what's enabled here. Cards are on by default; for a Swedish
      business selling into the EU, consider Klarna, iDEAL, Bancontact and SEPA
      Direct Debit. Note SEPA settles slowly, which interacts with how long a
      subscription sits in `incomplete`.
- [ ] **Statement descriptor** (Settings → Business). What shows on the
      customer's card statement. An unrecognisable one is a leading cause of
      chargebacks on subscriptions.
- [ ] **Public business name, support email/phone, address.** These appear on
      Checkout and on receipts.
- [ ] **Customer emails** (Settings → Customer emails). §2.3 covers the
      failed-payment ones; decide separately whether successful payments should
      send a receipt or invoice. Right now nothing in our own code emails a
      customer about billing at all — if Stripe doesn't, nobody does.
- [ ] **Checkout branding** (Settings → Branding): logo, colours. Defaults look
      like a test integration.
- [ ] **Terms of service and privacy links on Checkout.** The app already has a
      `/privacy` page; add both URLs so they appear at the point of payment.
- [ ] Confirm **sandbox and live are configured identically** — everything in
      this file has to be done twice, and drift between them means preview
      testing stops predicting production.

### 2.5 Decide what a chargeback should do

Not handled anywhere: `charge.dispute.created` isn't in the webhook's event
set, and nothing in the app reacts to a dispute. Today a customer can dispute a
payment and keep full paid access until the subscription lapses on its own.

This is a genuine gap I'd have flagged in the review had I been looking beyond
the subscription lifecycle, but the right behaviour is a policy question, not a
technical one — which is why it's here rather than already implemented.

- [ ] Decide the policy: revoke access immediately on dispute, or leave access
      and just alert someone?
- [ ] If revoking, handle `charge.dispute.created` (and `charge.dispute.closed`
      to restore access if the dispute is won).
- [ ] At minimum, make disputes visible — they're currently silent.

### 2.6 Check the state of existing usage rows

The sweep retires anything past Stripe's 35-day backdating window. If a backlog
already existed when this shipped, the first run retires the old part of it —
correctly, but it's revenue that was already lost, and it's better to know the
number than to find it in a log.

**Time-sensitive:** the cron runs daily at 02:00 UTC, so if it has already run
since the merge, the retired rows now carry `unreportableAt` and a reason in
`reportError`. The second query below finds them after the fact.

```sql
SELECT count(*) FILTER (WHERE "createdAt" < now() - interval '33 days') AS will_retire,
       count(*)                                                        AS total_unreported
FROM llm_usage
WHERE "reportedToStripeAt" IS NULL AND "unreportableAt" IS NULL;
```

If the sweep has already run, this finds what it retired:

```sql
SELECT count(*), min("createdAt"), max("createdAt"), sum("totalTokens")
FROM llm_usage WHERE "unreportableAt" IS NOT NULL;
```

- [ ] Run one or both against production.
- [ ] If either is non-zero, that usage was never billed and can't be. Worth
      knowing the value rather than letting it disappear into a log line.

### 2.7 Backfill `Subscription.stripeCreatedAt` (optional)

The stale-subject guard needs `stripeCreatedAt` to be set. Existing rows have
`NULL`, which is deliberately treated as "unknown, allow the write" — so the
guard is inert for them until the next webhook syncs that subscription, at
which point it self-heals.

- [ ] Either leave it (it heals on the next event for each subscription), or
      backfill from Stripe to close the window immediately. Only worth the
      effort if a resubscribe is likely in the meantime.

---

## 3. Worth considering — not defects, but the next things I'd look at

### 3.1 Warn users before cutting them off

Today the first signal a user gets that they've hit 2M tokens is a feature
refusing to work. Stripe's `billing.alert.triggered` (usage alerts) would let
us warn at, say, 80%.

- [ ] Decide whether to use Stripe's alerts or just derive it from the existing
      local `LlmUsage` aggregate, which already powers the billing page's
      progress bar and would need no new Stripe surface.

### 3.2 Currency

Pricing is hard-coded USD (`stripe-setup.ts`) for what appears to be a Swedish
business selling into the EU. Not wrong, but worth a deliberate decision rather
than a default — and it interacts with the Stripe Tax work in §1.1.

- [ ] Decide: stay USD, switch to EUR/SEK, or use Stripe's `currency_options`
      for per-currency pricing.

### 3.3 Integration tests against a sandbox

The 73 tests added in PR #62 are unit tests with a mocked Stripe and Prisma.
They pin down our logic, not our assumptions about Stripe's behaviour — and the
meter path's whole risk is that Stripe accepts a call synchronously and rejects
it asynchronously, which a mock can't reproduce.

- [ ] Consider a thin integration suite using `stripe listen` / `stripe trigger`
      against sandbox, covering at minimum: checkout → webhook → entitlements,
      and a deliberately malformed meter event reaching `/api/stripe/meter-errors`.

### 3.4 Revisit the daily-cron limit

The usage sweep runs daily because sub-daily crons aren't available on the
current plan. It compensates by draining the whole backlog in one invocation,
which fixes the throughput half of the problem — but not the timing half.

Subscriptions renew on their own anchor, not at 02:00 UTC. Usage that the fast
path missed and the sweep only recovers the next morning can land *after* that
period's invoice has finalised, at which point it's billed late or not at all.
A more frequent sweep would shrink that window from a day to an hour.

This is only worth money if the fast path is actually dropping usage. It
shouldn't be — `reportUsageToStripe` is awaited on every LLM call now — so
treat the alert from §2.1 as the trigger:

- [ ] If `[usage-sweep] stopped with work outstanding` or a non-zero recovered
      count shows up regularly, work out why the fast path is missing, rather
      than reaching for a more frequent sweep first.
- [ ] Only if that turns out to be unavoidable, price up a plan that allows
      sub-daily crons and change the schedule in `/vercel.json`. The route
      already drains in batches, so nothing else needs to change.

### 3.5 Housekeeping

- [ ] Rename the CI job `lint-and-typecheck` → something like `ci`, now that it
      also runs tests. Left alone deliberately in case a branch-protection rule
      requires the current name — check before renaming.
- [ ] `getEntitlements` assumes the base subscription item's billing period and
      the metered item's period are identical. True today (both created together
      on one monthly cycle), documented where it's relied on, but not enforced.
      If plan changes or proration ever separate them, the app and Stripe will
      disagree about how many tokens are included.

---

## Not doing, and why

- **Thin events for the main subscription webhook.** Stripe offers them, and
  they'd remove the API-version coupling. But v1 thin events are private
  preview, and the current snapshot handler re-fetches from the API anyway,
  which already gets most of the benefit. Revisit if it goes GA.
- **Stripe's LLM token billing product.** It would replace our meter/price
  setup and track model prices automatically — but it's private preview, and
  our graduated-tier setup already does what we need.

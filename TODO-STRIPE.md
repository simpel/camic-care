# Stripe — what's left

Follow-ups from the implementation review (`docs/stripe-implementation-review.md`)
and the fixes in PR #62. The code changes are done and merged/in review; what's
left is almost entirely **configuration in the Stripe and Vercel dashboards**,
which no amount of code can do for us.

Ordered by consequence. The first section is the part where shipping the code
without doing the config leaves a fix inert.

---

## 1. Blocking — the code is in place but does nothing until these are done

### 1.1 Subscribe the webhook endpoint to the new event types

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

### 1.2 Create the thin event destination for meter errors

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

### 1.3 Verify the live Stripe catalog actually matches the code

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

---

## 2. Should do — the fixes work, but nobody will notice when they don't

### 2.1 Point alerting at the failure logs

Every failure path added in PR #62 reports via `console.error`, matching the
rest of the codebase. That is only a safety net if something is watching. A log
nobody reads is not a safety net.

- [ ] Add a Vercel log drain or alert on these prefixes:
  - `[usage-sweep]` — rows retired as unreportable, or still failing. **Means
    metered revenue is being lost.**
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

### 2.4 Check the state of existing usage rows before the first sweep runs

The new sweep retires anything past Stripe's 35-day backdating window. If a
backlog already exists, the first hourly run will retire the old part of it —
correctly, but it's revenue that was already lost, and it's better to know the
number than to find it in a log.

```sql
SELECT count(*) FILTER (WHERE "createdAt" < now() - interval '33 days') AS will_retire,
       count(*)                                                        AS total_unreported
FROM llm_usage
WHERE "reportedToStripeAt" IS NULL AND "unreportableAt" IS NULL;
```

- [ ] Run against production before this deploys.
- [ ] If `will_retire` is non-zero, that usage was never billed and can't be.
      Worth knowing the value before it disappears into a log line.

### 2.5 Backfill `Subscription.stripeCreatedAt` (optional)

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
than a default — and it interacts with the Stripe Tax work in §1 above.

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

### 3.4 Housekeeping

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

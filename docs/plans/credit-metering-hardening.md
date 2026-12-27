# Credit metering hardening: leaks, precision, ledger, margin

Status: **All six phases implemented and committed on `preview`, tests green.**
Remaining follow-ups are calibration rather than code: `MIN_CHARGE_MILLICREDITS`
(Phase 3) and `CREDIT_ESTIMATES` (Phase 5) both want real `LlmUsage` percentiles
to tune against, and `AUTO_APPLY_DECREASES` (Phase 6) stays off until the
reconciliation pipeline has a track record. The promotion hazard below is
unrelated to this plan's work and still applies. Follows on from
[credits-billing-migration.md](./credits-billing-migration.md), which built the
credits system this document repairs. Nothing here changes what a tier costs or
how many credits it grants — this is about the *spending* half, which the
migration plan specified less tightly than the granting half.

## Correcting the economics first

An earlier read of this system concluded it "has no margin." That was wrong, and
the mistake is worth naming so it doesn't get re-derived: margin is not in
`CREDIT_COST_MICRO_USD`, it's in the tier prices.

`CREDIT_COST_MICRO_USD = 5_000` (`packages/billing/src/plans.ts:75`) is a
**cost-side** peg: one credit is $0.005 of provider spend. Revenue per credit
comes from the tier catalog:

| Tier | Price | $/credit | Gross margin |
|---|---|---|---|
| 100 credits | $1.99 | $0.01990 | 74.9% |
| 200 credits | $3.90 | $0.01950 | 74.4% |
| 400 credits | $7.64 | $0.01910 | 73.8% |
| 800 credits | $14.96 | $0.01870 | 73.3% |
| 1200 credits | $21.49 | $0.01791 | 72.1% |

So the designed ratio is **~3.6–4.0× cost**, degrading gently with tier size —
a deliberate volume discount. That's a conventional cost-plus credit model and
it's fine.

**Margin is uniform across models by construction.** Because a credit is a fixed
quantum of provider cost and every model's rates are in `MODEL_PRICES`, an
Opus call and a nova-micro call both return ~3.9× on what they cost. Model
choice moves *volume* of credits, never the ratio. That is a feature, not a gap —
it means repointing `AI_MODEL_*` at a pricier model degrades a user's remaining
allowance but never our margin.

What *is* broken is everything downstream of that peg.

## ⚠️ Promotion hazard (not part of this plan's work — recorded here so it isn't rediscovered late)

Production (`br-crimson-fog-abxbr4kr`) is intentionally old: `main` is ~70
commits behind `preview`, carries no credits migration, and its
`entitlements.ts` never reads `creditsBalance`. Pre-credits code against a
pre-credits database — consistent, not broken. **Leave it alone.** The local dev
branch (`br-misty-waterfall-aby2cdft`) is fully migrated; that's where credits
work gets tested.

Three things that will bite on the eventual `preview` → `main` promotion:

1. **The credits migration wipes billing rows.** It opens with
   `DELETE FROM "subscription"; DELETE FROM "billing_account"; DROP TABLE
   "free_paid_tier";` — a deliberate clean cutover, documented in the migration
   header, correct when "there are no existing subscribers" was true. Production
   now has 37 profiles.
2. **It runs automatically on deploy.** `packages/db`'s build script is
   `prisma generate && prisma migrate deploy && …`, so promotion applies it with
   no manual gate.
3. **Every existing profile lands on zero credits.** `creditsBalance` is
   `NOT NULL DEFAULT 0`, `canUseLlm` is `creditsBalance > 0`, and credits are
   only granted by signup enrollment or a Stripe webhook — neither fires for
   accounts that already exist. The migration contains no data statements and no
   backfill script exists (only `bootstrap-price-tier.ts`, which seeds the
   catalog, itself a prerequisite since the catalog webhook is not retroactive).

**Status: (1) and (3) are fixed** — the migration now preserves `billing_account`
(only `subscription` is wiped, and it's reconstructible from Stripe) and grants
starting credits with a matching ledger row. Verified end-to-end against a
throwaway Postgres: legacy rows and their `stripeCustomerId` values survive,
subscriptions clear, ledger balances reconcile. (2) is unchanged and fine — the
migration is now safe to run automatically.

Outstanding items, as resolved 2026-08-04:

- **No `enrollFreeTier` backfill is needed — closed.** A backfill would only
  rescue profiles predating the credits system, and per the product owner there
  are no paying customers and no real active users; the population that matters
  is the waitlist. Waitlist entries are not `Profile` rows (they live in the
  separate waitlist table from `20260727085219_waitlist_and_invite_codes`) — a
  waitlist user becomes a Profile only at signup, which already runs
  `enrollFreeTier` through Better Auth's `user.create.before` hook. That is the
  normal path, not a backfill.
- **The grant amount placeholder (100) is moot.** The grant only updates
  existing `billing_account` rows; with no real accounts it is a no-op. Left in
  place as cheap insurance so any stray test account gets credits rather than a
  silent lockout.
- **Bootstrapping the live-mode `PriceTier` catalog is owned by the product
  owner, handled manually.** Noted here because it is a genuine prerequisite
  rather than an optional step: `enrollFreeTier` resolves the free tier via
  `findActiveFreeTier` (the active `PriceTier` with `unitAmountCents === 0`),
  the catalog is populated by a webhook that is **not retroactive**, and
  `enrollFreeTier` is written to never throw. If the $0 Price has not been
  bootstrapped when the first user signs up, they get no Subscription, no
  BillingAccount and no credits, `canUseLlm` is false, and every AI feature is
  dead for them — silently, with no error surfaced to the user or the operator.

Editing this already-applied migration contradicts `packages/db/AGENTS.md`'s
"never edit an applied migration" rule. That rule assumes fix-forward is
possible; here it isn't, since Prisma runs the destructive migration first and
no later migration can restore deleted rows. The blast radius is one database:
preview branches clone from production (which has never applied it), so only the
dev branch carries the stale checksum and needs a reset.

## Problems

### P1 — Client abort spends tokens for free (revenue leak)

`apps/web/app/api/chat/route.ts:401` returns `result.toUIMessageStreamResponse()`
with no `consumeStream()` and no `abortSignal`. On client disconnect the stream
stops, `onFinish` never fires, and `runStreamText`'s `recordUsage` (the only
place a chat turn is metered — `packages/ai/src/run-llm.ts:208`) never runs. The
provider already billed us. Tab close, navigation, flaky mobile connection: all
free turns.

Confirmed against AI SDK docs — `consumeStream()` exists precisely to keep the
stream running to completion so completion callbacks fire on abort.

### P2 — Thrown calls spend tokens for free (revenue leak)

`recordUsage` is only reached on the success path
(`run-llm.ts:134,160`). A `generateObject` that throws `NoObjectGeneratedError`
because the model returned off-schema JSON has still consumed tokens. Same for a
provider error partway through a stream. Insight and report generation are
schema-pinned and therefore the most likely to hit this.

### P3 — Insufficient balance drops the debit entirely (revenue leak)

`debitCredits` (`packages/billing/src/entitlements.ts:151`) matches on
`creditsBalance >= credits`. Short balance → zero rows matched → throws →
`run-llm.ts:112` swallows it. Balance 3, call costs 10: user keeps 3 credits
*and* got the call. Compounds with `assertLlmAllowed` gating on `> 0`, so one
credit authorizes an arbitrarily expensive call.

### P4 — The credit quantum is too coarse for `ceil`

`creditsForCostMicroUsd` rounds up per call (`entitlements.ts:118`). At $0.005
granularity that rounding *is* the pricing on small calls:

| Call | Real cost | Debited | Effective markup |
|---|---|---|---|
| nova-micro extraction (3k in / 300 out) | 147 µUSD | 1 credit | ~34× |
| gpt-5-mini chat turn (4k in / 300 out) | 1 600 µUSD | 1 credit | ~3× |
| gpt-5-mini long turn (20k in / 800 out) | 6 600 µUSD | 2 credits | ~1.5× |

On top of the intended 3.9×. The distortion is inverted — cheapest work is most
overcharged, most expensive work approaches break-even — and it's invisible,
since nothing declares it. A user burning their allowance on many small
background calls is paying multiples of a user burning it on long chat turns.

### P5 — Debits write no ledger rows (audit gap)

`CreditTransaction` already carries `"debit"` in its documented `type` union
(credits-billing-migration.md, data model), but nothing writes one:
`prisma.creditTransaction.create` appears only in `sync.ts:298` (grants) and the
dev seed. `debitCredits` mutates the balance and records nothing.

Consequences: `balanceAfter` snapshots on grant rows are unreconcilable against
the live balance; support cannot answer "why is my balance 47?"; and a
mis-metered call is undetectable after the fact.

### P6 — No pre-authorization (structural cause of P1–P3)

The gate is `balance > 0` → call → debit after. Industry framing is blunt about
this shape: a balance reconciled after the call already absorbed the cost is a
billing report, not a credit system. P1, P2, and P3 are all the same bug —
the window between "provider billed us" and "we debited the user" — surfacing
three ways.

## Design decisions

**D1. Keep the peg global, keep it cost-side.** One balance requires one unit.
Per-model credit *values* would double-count the model (rates already vary
per-model) and make `creditsBalance` unanswerable. No change to
`CREDIT_COST_MICRO_USD`'s meaning.

**D2. Add a sub-unit rather than re-denominating tiers.** Store the balance in
**millicredits** (1 credit = 1000 millicredits, `CREDIT_SUBUNITS = 1000`).
Rounding then lands at $0.000005 granularity: the nova-micro call above debits
30 millicredits instead of 1 000, ~1.02× rounding markup instead of 34×.

Deliberately *not* shrinking the credit itself: the credit is a user-facing
number sourced from Stripe `price.metadata.credits`. Changing the quantum would
require re-tagging every Price (100 → 100 000) and re-writing all pricing copy.
The sub-unit is internal; the UI keeps showing whole credits.

**D3. Per-model margin multiplier — optional, off by default.** Add
`margin?: number` to `ModelPrice`, applied at the **debit** step only, never to
`LlmUsage.costMicroUsd`. That row must stay true provider cost or `/admin/billing`
stops being able to answer what anything cost. Default `1.0` preserves today's
uniform ratio; it exists so "extraction is cheap, charge closer to value" becomes
a decision someone makes rather than a side effect of rounding.

**D4. Reserve → call → settle.** Hold a conservative estimate before the
provider is touched; settle to actual after; release on any failure. Estimates
come from a per-feature constant (input token count isn't cheaply known
pre-call). Orphaned holds — process died mid-call — are swept by cron.

**D5. Never fail a user-facing call on an accounting error.** Existing posture,
preserved. A settle that fails logs and leaves the hold for the sweeper; it does
not surface to the user.

## Phases

One commit per phase, direct to `preview` (no branch/PR), per this repo's
multi-phase convention.

### Phase 1 — Stop the bleed

Smallest change that closes all three revenue leaks in the current shape. Ships
independently of everything below.

- `apps/web/app/api/chat/route.ts`: call `result.consumeStream()` (unawaited)
  before returning, and pass `abortSignal: req.signal` through `runStreamText`.
- `packages/ai/src/run-llm.ts`: wrap all three wrappers so a thrown call still
  records usage when the error carries a `usage` field, then rethrows.
- `packages/billing/src/entitlements.ts`: `debitCredits` clamps instead of
  dropping — debit `min(credits, balance)`, floor at zero, and log the shortfall
  as an overrun rather than throwing it away.

**Acceptance:** abort a chat turn mid-stream → `LlmUsage` row exists, balance
moved. Force a schema failure on an insight → same. Set a balance below a known
call's cost → balance lands at 0, shortfall logged.

### Phase 2 — Debit ledger

- `debitCredits` writes a `CreditTransaction { type: "debit", amount: negative,
  balanceAfter }` in the **same transaction** as the balance mutation.
- Backfill is not attempted (no historical debit data exists); note the ledger
  epoch in the row `note` or a migration comment.
- `/profile/billing` gains the transaction list; `/admin/users/[userId]` too.

**Acceptance:** balance is reconstructable by summing `CreditTransaction.amount`
for any profile from the epoch forward.

### Phase 3 — Millicredit precision

**Decision: ship revenue-protective.** Finer rounding on its own hands back the
`ceil` bonus, which is real money today. So the implicit markup becomes an
explicit, documented floor rather than disappearing:

```
charge = cost === 0
  ? 0
  : max(MIN_CHARGE_MILLICREDITS, ceil(cost × margin / µUSD_per_millicredit))
```

with `MIN_CHARGE_MILLICREDITS = 1000` (one credit). For every call costing ≤ 1
credit — all of the extraction tier and most chat turns — this is **identical to
today's charge**, so day-one revenue on that population is unchanged by
construction. The floor is a single named dial someone can lower deliberately
later, instead of a side effect of the quantum.

**The `cost === 0` carve-out is deliberate and load-bearing.** A zero-cost row
does not mean a free call — it means the provider or gateway returned usage we
couldn't read, which `recordUsage` already logs as an error
(`packages/ai/src/run-llm.ts:78`). Today those rows charge nothing
(`ceil(0/5000) = 0`, and `debitCredits` returns early on a non-positive amount).
Letting an unconditional floor bill a credit for them would charge users for our
own instrumentation failure and, worse, would make a metering outage look like
revenue. Fix the metering; never monetize the gap.

The only exposure is calls already costing **more** than 1 credit, where today's
whole-credit `ceil` adds a partial-credit bonus that finer rounding gives back.
That delta is being measured against real `LlmUsage` history rather than
estimated — see [credit-rounding-analysis.md](./credit-rounding-analysis.md).
**If the measured delta is negative, the global margin multiplier default is
raised to exactly offset it before this phase ships.** Net revenue change on day
one: zero or positive, never negative.

- Prisma migration: `BillingAccount.creditsBalance` → `creditMilliBalance`,
  existing values × 1000. `CreditTransaction.amount` likewise.
- `creditsForCostMicroUsd` → `milliCreditsForCostMicroUsd`, applying the floor
  and margin above.
- Grants (`sync.ts`) multiply tier `credits` by `CREDIT_SUBUNITS`.
- Every display path divides; UI copy unchanged.

**Acceptance:** a tier grant of 100 credits shows as 100 credits and stores
100 000. A call costing ≤ 1 credit debits exactly what it debits today.
Aggregate charge over a replay of real `LlmUsage` history is ≥ today's.

### Phase 4 — Per-model margin dial

- `margin?: number` on `ModelPrice`, defaulted `1.0`, documented as a
  pricing-side lever distinct from the cost rates beside it.
- Applied in the debit path only. `LlmUsage.costMicroUsd` unchanged.
- `/admin/billing` shows cost, charged, and realized ratio side by side.

**Acceptance:** setting `margin: 2` on one model doubles its debits and leaves
its recorded cost and every other model untouched.

### Phase 5 — Reserve / settle

The structural fix. Worth doing after 1–4 because those make it observable.

- New `CreditHold { id, profileId, feature, milliCredits, createdAt }`.
- `reserveCredits(profileId, estimate)` — atomic decrement + hold row, throws
  `UsageLimitError` when the balance can't cover the estimate. Replaces
  `assertLlmAllowed`'s `> 0` check as the real gate.
- `settleHold(holdId, actualMilliCredits)` — refund or top up the difference,
  write the `"debit"` ledger row, delete the hold.
- `releaseHold(holdId)` on any failure path.
- Per-feature estimate constants next to `MAX_OUTPUT_TOKENS` in
  `packages/ai/src/models.ts`.
- Cron sweeper releases holds older than ~15 min.

**Acceptance:** kill the server mid-call → hold is swept, balance restored. A
user at 1 credit cannot start a call estimated at 50.

### Phase 6 — Self-correcting model rates (reconciliation)

> **Removed** with the move to Microsoft Foundry (Azure OpenAI): Azure has no
> per-model spend report to reconcile against, so the cron and
> `reconciliation.ts` are gone and `MODEL_PRICES` is the rate table again.
> Kept below as the record of what was built.

`MODEL_PRICES` is hand-entered list prices, and the file says so itself: they
drift, gateway pricing can differ from a provider's own page, and nobody is
going to re-check them on a schedule. The provider SDK installed at the time
exposes what we were *actually* charged —
`getSpendReport({ groupBy })` (aggregate cost + token counts per dimension),
`getGeneration(id)` (`totalCost` per generation), `getCredits()` — so accuracy
can be measured rather than assumed.

**What is fixed, and what absorbs a price change.** Stated explicitly because
getting this backwards silently destroys margin:

| Fixed | Absorbs the change |
|---|---|
| Subscription price per tier (Stripe-owned) | — |
| Credits granted per tier | — |
| `CREDIT_COST_MICRO_USD` — the cost-side peg | — |
| — | **How much work one credit buys** |

A provider raises prices → that model's calls debit proportionally more
credits → a user's balance buys less work → margin holds at ~3.9×. The
subscriber's monthly fee never moves; their throughput does.

> ⚠️ **Do not float `CREDIT_COST_MICRO_USD` with observed cost.** It reads like
> the natural "self-correcting" move and it is exactly backwards: if the peg
> rises with cost, a call debits the *same* credits as before and we absorb the
> increase. Revenue per credit is fixed by the tier price, so anything raising
> the cost side of the peg comes straight out of margin, at precisely the moment
> costs are rising. The peg is constant *so that* margin is protected; the rates
> move instead.

**Source of truth inverts.** Observed rates become authoritative;
`MODEL_PRICES` demotes from "the table" to a cold-start seed:

1. `ModelRate` (DB) — written by the reconciliation cron. Authoritative.
2. `MODEL_PRICES` (code) — seed for a model with no observations yet.
3. `FALLBACK_PRICE` — unpriced, unobserved, deliberately pessimistic.

This is deliberately **not** an override layer stacked on the code table. The
code table is a bootstrap default, nothing more.

**Deriving the rates.** A spend report gives one `totalCost` per model against
both input and output token counts — splitting that into separate input and
output rates is underdetermined (one equation, two unknowns). Use a
determinate **per-model calibration factor** instead: `observed cost ÷ modelled
cost` over the window, applied to that model's existing rate shape. Exact,
degrades gracefully (a model with no traffic keeps its seed rates rather than
deriving nonsense from a three-call sample), and auditable as a single number.

**Guardrails:**

- **Bounded** — auto-apply only within a sane drift band (~±25%). A 10× swing
  is far more likely a bug in the reconciliation than a real price change:
  alert, don't apply.
- **Asymmetric** — increases protect margin and can land automatically;
  decreases give money away and warrant a human look.
- **Minimum sample** — don't recalibrate a model off a handful of calls.
- **Audited** — every change writes model, old rate, new rate, evidence window,
  observed drift.
- **Never retroactive** — existing `LlmUsage.costMicroUsd` stays frozen, same
  rule as today. A correction changes what future calls cost, never what past
  ones did.

**Relationship to Phase 3.** Largely dissolves its blocker. Phase 3 is about
rounding granularity, this is about rate accuracy — but reconciliation produces
exactly the realized-cost-vs-charged-credits data Phase 3 needs to set its floor
and quantum from measurement instead of guesswork. Sequence this first.

**Open question:** a user's throughput silently shrinking when upstream prices
rise is correct economically but invisible to them. Worth deciding whether that
surfaces anywhere, and whether a large enough drift should instead trigger a
model swap (`TIER_MODELS` is the real lever for holding throughput steady).

## Open questions

1. **Estimate sizing (Phase 5).** Too tight and legitimate long turns get
   refused; too loose and a user's usable balance shrinks. Suggest starting at
   `MAX_OUTPUT_TOKENS[feature]` priced at the conversation-tier rate, then tuning
   against real `LlmUsage` percentiles.
2. ~~**Does Phase 3 change what a tier buys?**~~ **Resolved** — the
   `MIN_CHARGE_MILLICREDITS = 1000` floor holds sub-credit calls at exactly
   today's charge, so a tier buys the same amount of background work it does
   now. Tier credit counts do not move. Remaining exposure is limited to
   above-one-credit calls and is being measured, not assumed.
3. **Should `assertLlmAllowed`'s `> 0` survive Phase 5?** Proposed: no, replaced
   by the reservation check. Confirm nothing else depends on the loose gate.
4. **Per-model margin values (Phase 4).** Ship at `1.0` everywhere. Needs a
   product/finance call before any model gets a different number.

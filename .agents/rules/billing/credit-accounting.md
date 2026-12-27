---
trigger: glob
glob: packages/billing/**
description: "@repo/billing credit accounting — the reserve->call->settle per-call gate, CreditHold and the stale-hold sweeper, micro-USD as the unit of account, and the admin cost/margin views. Also loaded via packages/billing/AGENTS.md's import for Claude Code."
---

# @repo/billing — credit accounting

How a credit is spent and reconciled. The gate that decides whether a
profile may spend at all is in `.agents/rules/billing/conventions.md`; how
credits are granted in the first place is in
`.agents/rules/billing/credit-grants.md`.

- **`canUseLlm` gates purely on `BillingAccount`'s raw millicredit total
  being `> 0` — `includedUsageMicroUsd` no longer feeds it.**
  `includedUsageMicroUsd(basePriceUsdCents)` (60% of the plan price, measured
  at provider cost) is now informational only, used by admin cost/margin
  views and legacy copy that hasn't migrated to the tier catalog's per-tier
  `credits` figure — it exists so a single heavy user's cost doesn't run
  away unnoticed, not to gate anything. `canUseLlm`/`getEntitlements` stay a
  plain read for UI decisions ("can this user use AI at all" —
  `apps/web/app/api/chat/route.ts`, `@repo/mcp`'s `insights-deep.ts`); they
  don't gate any specific call's cost. **The raw balance can be negative**
  (see the next bullet), and `canUseLlm` reads that raw number — every
  user-facing display (`Entitlements.creditsBalance`/
  `subscriptionCreditsBalance`/`topupCreditsBalance`) clamps it to a floor
  of zero instead, so nobody sees a negative credit count; only somewhere
  reading `BillingAccount` directly (an admin support view, if one gets
  built) would show the real number.
- **The per-call gate, as of Phase 5, is reserve->call->settle, not a
  balance check — and as of the overdraft fix below, the reservation half of
  that gate is `balance > 0`, the same threshold `canUseLlm` uses, not
  `balance >= estimate`.** `reserveCredits(profileId, feature, estimate)`
  atomically decrements the balance by a per-feature credit estimate
  (`@repo/ai`'s `estimateMilliCreditsForResolution`, computed from the
  feature's *resolved* `ModelPreset` — model + margin — rather than a frozen
  per-feature constant, since presets are admin-editable at any time; see
  `packages/ai/AGENTS.md`) and inserts a `CreditHold` row, throwing
  `UsageLimitError` only when the balance is already at or below zero — a
  positive balance that's merely short of the estimate still reserves the
  *full* estimate and lets the call run, which can leave the balance
  negative afterward. That's deliberate, not a bug: refusing a call because
  its estimate exceeds a small-but-real balance is what produced the
  original complaint this behavior fixes — a user with a few credits left
  sees "you have credits" everywhere in the UI, then gets refused with no
  explanation reaching the chat at all. Letting the balance-emptying call
  through and blocking every one after it (same `> 0` check, now seeing a
  non-positive number) means the account still stops spending at exactly
  one call past its last positive balance, just with the failure landing on
  a call that's actually out of credits instead of one that merely looks
  short on paper. This, not `assertLlmAllowed`'s old `balance > 0` check, is
  what `packages/ai/src/run-llm.ts`'s three wrappers call before touching
  the provider. `settleHold(holdId, actualCredits)` reconciles the hold
  against the call's real cost once it's known — refund an overestimate
  (topup-first, capped at what this hold actually drew from each bucket), or
  collect the rest of an underestimate **unclamped** (unlike
  `debitCredits`'s standalone use of the same `debitLocked` helper) since
  this is truing up a call `reserveCredits` already committed to running, so
  the full shortfall has to land even if it drives the balance further
  negative — then writes the one `CreditTransaction` debit row for the
  *actual* amount, and deletes the hold — wired into `recordUsage`'s
  `onFinish`/success path in `run-llm.ts`. `releaseHold(holdId)` returns the
  full estimate with no ledger row, for any path that spent nothing (a call
  that errored before reaching the provider, or a stale hold reclaimed by
  the sweeper). `creditsForCostMicroUsd` converts a provider-cost figure
  into credits (rounding up) either way. Every one of these follows the same
  log-and-swallow posture as the rest of this file: a settle/release failure
  must never surface as a user-facing error, since the model call itself
  already succeeded or never started — it just leaves the hold for
  `apps/web/app/api/cron/credit-hold-sweep` (`sweepStaleHolds`, ~15 minute
  cutoff) instead of losing it. `debitCredits(profileId, credits)` (the old
  post-hoc atomic conditional decrement) is still exported, still floors at
  zero, and still has its own tests, but nothing in `run-llm.ts` calls it
  anymore — kept as a lower-level primitive rather than removed. It and
  `settleHold`'s extra-draw branch now share `debitLocked` via an
  `allowNegative` flag rather than sharing one fixed floor-at-zero
  behavior — see that parameter's doc comment in `entitlements.ts` for why
  the floor stays on for `debitCredits` but has to come off for settling an
  already-reserved call.
- **The unit of account is one micro-USD of AI usage cost**, not a token.
  Every `LlmUsage` row carries `costMicroUsd` — what the call cost at the
  rates of the model that served it, priced at write time by @repo/ai's
  `usageCost` and frozen there. That single number is what the included
  allowance is measured against and what `/profile/billing`, `/admin/billing`,
  and `/admin/users/[userId]` display. Tokens are still recorded and shown,
  but they gate nothing: the same 2M tokens is worth 8 cents of work on the
  extraction tier and $7 on a conversation-tier model, so a token is not a
  unit of value.
  - A model missing from `MODEL_PRICES` is charged at @repo/ai's
    `FALLBACK_PRICE` (Sonnet-class) rather than at zero. Those rows set
    `costEstimated`, and `/admin/billing` flags them.
  - Subscribers get one warning email at `USAGE_ALERT_THRESHOLD` (80%) of the
    included allowance per period — `apps/web/app/api/cron/usage-alerts`,
    idempotent via `UsageAlert` claim rows. It's transactional (no
    unsubscribe): it's a notice about the plan they pay for.
- **Admin cost/margin visibility** (`apps/web/app/admin/billing/page.tsx`,
  `apps/web/app/admin/users/[userId]/page.tsx`): since each tier is a fixed
  price for a fixed credit allotment, a heavy user's real AI cost can exceed
  what their tier charges — these pages exist to make that visible per-user
  and app-wide, using `getUsageCostSummary`/`getUsageCostByProfile`
  (`packages/db/src/queries/usage.ts`) against the profile's subscribed
  `PriceTier`.

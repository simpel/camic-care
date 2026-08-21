---
trigger: glob
glob: packages/billing/**
description: "@repo/billing entitlements and pricing — the credits-only gate (there is no free/paid feature split), getEntitlements/assertLlmAllowed, and why no tier price is ever a literal. Also loaded via packages/billing/AGENTS.md's import for Claude Code."
---

# @repo/billing — entitlements & pricing

The gate that answers "may this profile spend on an LLM at all", and where a
tier's price comes from. Spending and reconciling a credit is
`.agents/rules/billing/credit-accounting.md`; granting one is
`.agents/rules/billing/credit-grants.md`.

- **There is no free/paid feature split.** Every user — on the $0 tier or
  any paid tier — can use every feature (techniques, memory, checkins,
  session history/analysis, deep insights, in-app chat, progress reports,
  goal tracking). The only remaining gate is credits: an LLM-costing call
  debits `BillingAccount.creditsBalance`, and a zero balance blocks further
  LLM use. Non-LLM reads/writes are never gated for anyone. See issue #113
  ("Remove gated-feature tiering") for the removal of the old tier-based
  gate (`Entitlements.paid`, `NotSubscribedError`,
  `packages/billing/src/features.ts`'s `Feature`/`Tier`/`FEATURE_TIER`,
  `canAccessFeature` — none of that exists anymore).
- `getEntitlements(userId)` / `assertLlmAllowed(userId)` in
  `src/entitlements.ts` are the only sanctioned way to answer "has credits
  to make an LLM call?" — that's the **only** thing they gate now.
  `assertLlmAllowed` throws `UsageLimitError` when `creditsBalance <= 0`,
  full stop; there's no separate "not subscribed" case (`NotSubscribedError`
  was removed along with the tier gate). They're pure DB reads (User role +
  Subscription + BillingAccount) — **never** call the Stripe API on a
  request hot path.
- `User.role === "admin"` is checked inside `getEntitlements` and returned as
  `isAdmin` — informational only, it grants **no** credits or special access
  by itself. This reads the same `role` field that gates the
  content-management `/admin` CMS area (`apps/web/lib/require-admin.ts`), but
  the two checks are kept as separate call sites/predicates on purpose, so
  "can manage content" and "has AI credits" can't drift into meaning the
  same thing by accident.
- `paidProfileWhere()` matches anyone with a real Subscription row —
  effectively all signed-up users, since free-tier enrollment gives everyone
  one (see issue #110/#115). It's still exported and used by the
  report/reminder/prompt/usage-alert crons to find their batch of profiles;
  `PAID_STATUSES`/`status`/`periodStart`/`periodEnd` on `Entitlements` stay
  informational (a subscription's billing-period bookkeeping), they just
  don't gate anything by themselves anymore — only `creditsBalance` does,
  via `canUseLlm`. The old admin-comp mechanism (`FreePaidTier`, a row with
  no Subscription that counted as paid) no longer exists: a comp is now a
  real Stripe subscription with a 100%-off coupon, flowing through the same
  `subscription` branch with no special case (see
  `apps/web/app/api/admin/users/[userId]/free-paid-tier/route.ts`).
- The legacy included-allowance knobs live in `src/plans.ts`
  (`INCLUDED_USAGE_SHARE`, `includedUsageMicroUsd`) — informational only now
  (see "What we sell" in `packages/billing/AGENTS.md`), not the current
  pricing model. It's also
  exported as the pure subpath `@repo/billing/plans` so client-bundled
  billing UI (`/profile/billing`) can read plan constants without pulling
  Prisma in; the file carries no imports at all, since tier prices/names/
  credits are no longer constants it could hold.
- No tier's price is a literal or a build-time value anywhere — each lives on
  its `PriceTier` row, read directly (`prisma.priceTier.findMany`) wherever
  the catalog needs to be shown. `catalog-sync.ts`'s `getBasePriceUsdCents()`
  is the one exception: a plain DB read of the lowest-priced active paid
  tier, used only where legacy single-price copy hasn't migrated to the
  per-tier catalog yet. The `PriceTier` table is
  webhook-synced from Stripe (`price.*`/`product.*` events, see the module
  doc comment above) — that webhook is the *only* source of truth for price,
  so a change in the Stripe Dashboard reaches every caller the moment the
  webhook lands, no build or deploy involved. There used to be a separate
  build-time fetch (`scripts/fetch-price.mjs` writing a committed
  `generated/price.json`) feeding a `BASE_PRICE_USD_CENTS` constant in
  `plans.ts`; it was removed because it was a second, out-of-band price
  source that could drift from the `PriceTier` catalog the rest of the
  package already trusted. Never reintroduce a cached/literal copy of the
  price — always call `getBasePriceUsdCents()`.
- **Credit accounting** (the reserve->call->settle per-call gate, `CreditHold`, micro-USD as the unit of account, admin cost/margin views) is split into [`.agents/rules/billing/credit-accounting.md`](../../.agents/rules/billing/credit-accounting.md), and **Stripe client & webhook handling** into [`.agents/rules/billing/stripe-webhooks.md`](../../.agents/rules/billing/stripe-webhooks.md) — this file grew past the ~10,000-character re-split threshold in root `AGENTS.md`. `packages/billing/AGENTS.md` imports both for Claude Code; Antigravity loads them glob-scoped to `packages/billing/**`.

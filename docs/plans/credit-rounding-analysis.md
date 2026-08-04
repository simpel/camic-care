# Credit-rounding revenue impact: millicredit precision + 1-credit floor

**Question:** if we replace today's whole-credit charge (`Math.ceil(costMicroUsd / 5000)`)
with millicredit precision (`max(1000, ceil(costMicroUsd * 1000 / 5000)) / 1000` credits,
1 credit = 1000 millicredits, 5000 micro-USD = 1 credit), do we lose revenue?

**Short answer: on the only real data available, no — the change is revenue-*positive*
(+6.67%), because the unconditional 1-credit floor charges more for near-free calls than
it saves on expensive ones. But that data is 32 rows from one test profile over 12 days,
none of which cost more than one credit, so it cannot validate the actual failure mode the
proposal is meant to fix. See "Decision" at the bottom before shipping.**

## 1. Data provenance

- **Reachable: yes**, via the Neon MCP connection. Project `Camic Health`
  (`super-poetry-91139209`, org `simpel`), default branch, table `llm_usage`
  (Prisma model `LlmUsage`, snake-cased). No writes/schema changes were made — every
  query below was a read-only `SELECT`.
- `.env` files were checked for `DATABASE_URL` (`.vercel/.env.preview.local`,
  `apps/web/.env.local`, `packages/db/.env`) only to confirm a connection target
  existed; no values were read or printed. The Neon MCP tools connect independently of
  those files, so `DATABASE_URL`'s actual value was never needed.
- **⚠️ Sample size, stated loudly: 32 rows total, from 1 distinct `profileId`, spanning
  2026-07-22 to 2026-08-03 (12 days).** `costEstimated` is `false` on every row (no
  fallback-priced calls). This reads as one developer's manual test traffic, not
  production usage — there is no meaningful "last 30 days vs. all-time" split to report
  because the entire table *is* the last 30 days. **Do not treat the measured numbers
  below as a production revenue forecast.** They tell us what the query returns today,
  not what will happen once real subscribers generate volume.

## 2. Measured results (all 32 rows = last 30 days, identical)

### Overall

| | value |
|---|---|
| row count | 32 |
| sum `costMicroUsd` | 9,865 micro-USD ($0.009865) |
| credits charged, today's rule (`ceil(cost/5000)`) | **30** |
| credits charged, proposed rule (`max(1000,ceil(cost/5))/1000`) | **32.000** |
| delta | **+2.000 credits (+6.67%)** — a gain, not a loss |
| calls ≤ 5000 µUSD (≤1 credit, unaffected by finer rounding itself) | 32 / 32 (100%) |
| calls > 5000 µUSD (where finer rounding could reduce the charge) | 0 / 32 (0%) |
| charged-credit revenue lost on calls > 5000 µUSD | **$0 / 0 credits — no such calls exist in this data** |

The entire +2-credit delta comes from 2 rows with `costMicroUsd = 0` (both
`chat`/`openai/gpt-5-nano`, empty-response/aborted turns): today's `ceil(0/5000) = 0`
credits; the proposed rule's floor charges `max(1000, 0)/1000 = 1` credit **even for a
$0 call**, because the floor is unconditional ("minimum charge per call") rather than
conditional on the call having cost anything. That is the one edge case worth a product
decision before shipping — see §4.

### By feature

| feature | n | Σcost µUSD | today credits | proposed credits | Δ | Δ% |
|---|---:|---:|---:|---:|---:|---:|
| chat | 11 | 7,945 | 9 | 11.000 | +2.000 | +22.22% |
| summary | 5 | 227 | 5 | 5.000 | 0 | 0% |
| insight_patterns | 5 | 449 | 5 | 5.000 | 0 | 0% |
| checkin_tags | 3 | 267 | 3 | 3.000 | 0 | 0% |
| insight_themes | 6 | 741 | 6 | 6.000 | 0 | 0% |
| report | 2 | 236 | 2 | 2.000 | 0 | 0% |

All of the delta sits in `chat` (the two $0 rows). Every extraction-tier feature is
unaffected — the floor never bites (all their costs are already >0 and ≤1 credit) and
none of them get anywhere near the 5000 µUSD threshold (max observed: 147 µUSD,
~3% of one credit).

### By model

| model | n | Σcost µUSD | today credits | proposed credits | Δ | Δ% |
|---|---:|---:|---:|---:|---:|---:|
| openai/gpt-5-nano | 11 | 7,945 | 9 | 11.000 | +2.000 | +22.22% |
| amazon/nova-micro | 21 | 1,920 | 21 | 21.000 | 0 | 0% |

**Important caveat on this table:** `openai/gpt-5-nano` is what these historical rows
actually used, but `packages/ai/src/models.ts`'s `TIER_MODELS.conversation` (the
current default for the `chat` feature) is now `openai/gpt-5-mini` — roughly **5x**
gpt-5-nano's per-token rate (input $0.25 vs $0.05/Mtok, output $2.00 vs $0.40/Mtok; see
`packages/ai/src/model-pricing.ts`). This dataset predates or bypassed that change, so
it understates what a `chat` call costs *today*. See §3.

## 3. Analytical model: repricing the real chat transcripts at the current default model

Because the measured data uses a stale/cheaper chat model and contains zero calls above
one credit, it can't exercise the mechanism the proposal targets. To sanity-check
whether that mechanism is *reachable* under current pricing, I took the 11 real `chat`
rows' **actual measured token counts** (real/measured) and repriced them (assumed) at
`openai/gpt-5-mini`'s published rate (`packages/ai/src/model-pricing.ts`, "list prices
as of mid-2026, entered by hand" per that file's own caveat) with 0 cached tokens
(matches every real row). **Token counts are measured; the price applied to them is
today's code default, not what was actually billed on these calls — this whole section
is a hypothetical, not a second measurement.**

| cost µUSD (assumed, gpt-5-mini rate) | today credits | proposed credits |
|---:|---:|---:|
| 0 | 0 | 1.000 |
| 0 | 0 | 1.000 |
| 1,811 | 1 | 1.000 |
| 1,841 | 1 | 1.000 |
| 2,010 | 1 | 1.000 |
| 3,123 | 1 | 1.000 |
| 4,760 | 1 | 1.000 |
| 4,835 | 1 | 1.000 |
| 4,838 | 1 | 1.000 |
| 6,598 | 2 | 1.320 |
| 9,906 | 2 | 1.982 |

Totals: today = **11 credits**, proposed = **12.302 credits**, Δ = **+1.302 (+11.84%)** —
still a net gain, but for a different reason than before: **2 of 11 calls now cross the
5000 µUSD threshold**, and on those two the proposed rule genuinely charges less
(2 → 1.320 and 2 → 1.982; combined **-0.698 credits**, a **-17.45%** reduction on just
that pair). The two $0-floor rows (+2.000 credits) still outweigh that reduction overall,
but this shows the loss mechanism is real and reachable once per-call cost grows past
~$0.005 — plausible for `chat` under the current default model given a long-enough
conversation (12k input / 3.4k output tokens, the heaviest real row, already produces
this at gpt-5-mini rates).

The general rule, from the arithmetic (not an assumption):
- For any call costing **≤ 5000 µUSD**: `today == proposed` exactly (both charge 1
  credit if cost > 0, 0 vs. 1 if cost == 0 — the floor edge case above).
- For any call costing **> 5000 µUSD and not an exact multiple of 5000**: `proposed <
  today`, by up to just under 1 whole credit per call (worst case: a call costing
  `5000·k + 1` µUSD saves ~1 credit vs. today's rule, which still rounds it up to
  `k + 1`).
- Revenue is **never** reduced on a call at or under the floor; it can **only** be
  reduced on calls that already exceed the current 1-credit threshold.

## 4. Decision

**Does shipping millicredit precision with a 1-credit floor lose revenue? Not on the
data available — the opposite, by a small margin, and for a reason unrelated to the
finer rounding itself (the floor).** Concretely:

- On the real `LlmUsage` table (32 rows, 1 profile, 12 days, all costs ≤ 1 credit): **no
  loss — a +2 credit / +6.67% gain**, entirely from the floor turning 2 zero-cost calls
  into 1-credit charges. Zero rows exercise the "finer rounding reduces the charge"
  mechanism, so this dataset cannot confirm or rule out a loss at realistic scale.
- Repricing the same real chat transcripts at the model `chat` actually uses today
  (`openai/gpt-5-mini`, not the `gpt-5-nano` these rows were billed under): still a net
  gain (+1.302 credits / +11.84%), but now for a mix of reasons — 2 calls do lose money
  to finer rounding (-0.698 credits combined, -17.45% on that subgroup), just not enough
  to outweigh the floor's gain on cheap calls in an 11-row sample.
- **The only scenario in which this change loses money is a traffic mix skewed toward
  calls that already cost more than one credit (>5000 µUSD) with few or no near-free
  calls to offset via the floor.** That mix does not exist in the measured data and
  can't be confirmed or denied from 32 rows off one test account.

**Offsetting margin multiplier:** since the measured data shows no loss, no multiplier is
needed to protect revenue today. For the one bucket that *did* show a loss — the two
repriced (hypothetical) chat calls that cross 5000 µUSD — a global multiplier applied to
cost before the credit conversion of **1.211** (search: cost × 1.211 → proposed credits
sum back to today's 4 credits for that pair, to 3 decimals) would exactly neutralize it.
Treat this number as illustrative of the fix's shape (a ~21% markup on cost-to-credits
fully absorbs the finer-rounding "discount" on today's heaviest observed chat turn), not
as a recommended production constant — it's derived from 2 hypothetical repriced rows,
not measured spend.

**Recommendation:** the floor makes this change safe to ship *as measured*, but the
measurement is too thin to be the real answer. Before relying on it: re-run this same
query after the app has real paid-tier chat volume under the current `gpt-5-mini`
default (more profiles, more multi-thousand-token turns), and specifically watch the
`calls > 5000 µUSD` share — that is the only number that determines whether this change
costs anything. Separately, decide on purpose (not by accident of the arithmetic)
whether a `$0`-cost call should really be charged 1 credit under the floor — that
edge case is the single largest driver of "gain" in every sample above and reads more
like an oversight than an intended monetization decision.

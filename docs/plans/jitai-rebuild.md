# JITAI rebuild — status

Rebuilding the technique-surfacing decision as a real **just-in-time adaptive
intervention**. Four PRs; three are done. This file is the handover: what
shipped, what is deliberately not built, and what PR4 is.

**Last updated:** 2026-09-03, after `ad2096c`.

---

## Where things stand

| PR | What | State |
|---|---|---|
| **PR1** | Measurement — `PracticeRating`, the reward function, the `TechniqueUsage` wrong-event fix | **Merged** as [#241](https://github.com/simpel/camic-health/pull/241) (`55ac90f` on `preview`) |
| **PR2** | Decision layer — availability, state, features, Thompson sampling, veto, server-owned offer, `/admin/decisions` | **Open** in [#242](https://github.com/simpel/camic-health/pull/242) |
| **PR3** | Learning — Bayesian fit, doubly-robust OPE, promotion rule, nightly cron, admin actions | **Open** in the same PR, as separate commits |
| **PR4** | Simulator, proximity-proxy validation, admin embedding-model config | **Not started** |

PR2 and PR3 share one branch and one pull request, at the user's request
("we can continue in this branch but with separate commits").

- **Branch:** `claude/jitai-decision-layer`, based on `preview`
- **PR:** #242, `OPEN`, base `preview`, 105+ files
- **Commits, oldest first:**
  - `224a25b` Land the decision layer's schema and data access
  - `d16cb47` Add the decision module: availability, state, features, sampling, veto
  - `973a51c` Swap the gate for the policy, and let the server own the offer
  - `d2b2a3f` Close the loop: accrue rewards, and rebuild the admin surface around them
  - `1c4f790` Rewrite the docs for a policy, and delete what described a gate
  - `b421561` Fit a policy: Bayesian linear regression and doubly-robust evaluation
  - `ad2096c` Close the loop: train a policy nightly, and refuse to promote it lightly

**Green as of `ad2096c`:** `pnpm run check-types` 7/7, `pnpm run lint` clean,
289 `@repo/ai` + 47 `@repo/db` + 145 `web` + 85 `evals` tests. Migrations replay
from empty against a throwaway pgvector container with `prisma migrate diff`
reporting no drift.

> **Note on the eval suite's script name:** it is `pnpm --filter evals validate`,
> **not** `test`. `evals/package.json` has no `test` script, so
> `pnpm --filter evals test` exits 0 having run nothing — which looks like a
> passing suite. This has already wasted one turn.

---

## Why this was rebuilt

The predecessor asked one question — is this turn's cue proximity above
`minProximity` — and cut hard on the answer. Four faults, and they compound:

1. **Nothing knew whether an offer helped.** The nightly job optimised
   gate-clear rate and card-tap rate. Both measure engagement.
2. **The data was confounded by construction.** Offers existed only on turns the
   gate liked, so a conversion could never be separated from "this person was
   already reaching for help".
3. **The bar could not be evaluated.** Gating on a continuous signal means never
   observing what happens below it. Being wrong produced no evidence.
4. **One state where the framework describes three.** Cue proximity measures
   distress. A settled, reflective moment looked identical to silence, so values
   work and behavioural activation were structurally unreachable unprompted.

The single structural change: **relevance is a feature, not a gate.** Only
categorical safety and cost questions remain hard blocks.

### Research grounding

Named patterns, not invention — JITAI's six components and the
vulnerability/opportunity/receptivity three-state model (Nahum-Shani et al.
2018); micro-randomized-trial availability-then-randomization; Thompson-sampling
contextual bandits (HeartSteps, Oralytics, Drink Less); dosage with a quadratic
burden term; LLM-as-veto over a policy-proposed action (LLM4TS); doubly-robust
off-policy evaluation for promotion; single-item/ultra-brief outcome measures
(ORS/SRS, SUDS).

---

## Standing principles for this work

These were set by the user and are still in force.

- **No backwards optimisation.** Today's behaviour is not a target and not a
  baseline to match. No policy tuned to reproduce the old gate, no metric
  defended because the old system scored well on it. This has already had to be
  enforced once — an earlier draft of the plan had PR2 starting from a policy
  that "approximates today's behaviour" and PR4 beating "a replica of today's
  threshold gate". Both were removed.
- **Dead code comes out as we go.** Not deferred.
- **Every model this subsystem calls is admin-controllable** through
  `/admin/models`, not through constants.
- **Green field.** No compatibility shims, no legacy payload shapes, no columns
  retained "in case".

---

## What shipped

### PR1 — measurement (merged, #241)

- `PracticeRating` — `threadId` + `phase {pre,post}` + `distress` 0–10 +
  `skipped`, unique on `(threadId, phase)`. Two CHECK constraints: the distress
  range, and `skipped` XOR a distress value.
- Its own table, **not** `MoodCheckin`. A pre-session rating is taken when
  somebody is most distressed, so feeding those into the mood series would drag
  the trend down exactly on the days people use the product, make
  `computeEarlyWarning` fire hardest for the most engaged users, and suppress
  the check-in email. Different construct, too: check-in is "how has it been",
  this is momentary distress about one specific thing.
- **Scale hazard, centralised once:** `MoodCheckin.rating` is 1–10 where higher
  is *better*; `PracticeRating.distress` is 0–10 where higher is *worse*. One
  helper, `relief(pre, post)` in `packages/db/src/constants.ts`, is the only
  place the two directions meet.
- `distress_rating` chat tool + `DistressScaleButtons`, reusing the existing
  rating button row.
- `packages/ai/src/jitai/reward.ts` — `CURRENT_REWARD_VERSION = 1`,
  `REWARD_WEIGHTS`, `computeReward`.
- **The wrong-event fix.** `getTechnique()` used to write a `TechniqueUsage` row
  — i.e. whenever anything *read* a technique record — so the only outcome
  learner in the product was correlating mood against lookups. It is now written
  by `launchSession` (new sessions only) and, at its own surface, by the MCP
  connector, where a lookup genuinely *is* practice starting.

### PR2 — the decision layer

```
availability ──▶ retrieval ──▶ state ──▶ draw ──▶ veto ──▶ deliver
   (free)        (1 query)     (pure)   (pure)  (1 call)   (server)
```

**Schema.** `DecisionPoint` (the spine, one row per main-thread turn),
`DecisionCandidate`, `InterventionOffer`, `PolicyVersion`, `PolicyConfig`,
`RetrievalConfig`, `TechniqueCue.stateFamily`. Dropped: `SuggestionPolicy`,
`SuggestionGateEvent`, `TechniqueOffer`, `TechniqueOfferCandidate`.
`SuggestionPolicyAdjustment` was **renamed** `RetrievalConfigAdjustment` and
kept.

**`packages/ai/src/jitai/`** — `availability.ts`, `state.ts`, `features.ts`,
`thompson.ts`, `veto.ts`, `decide.ts`, plus a `.test.ts` beside each pure
module.

**Retrieval.** The proximity probe and `searchTechniques` merged into one
`retrieveCandidates()` scan returning the ranked candidates *and* per-state-family
proximity. One round trip instead of two, and probe/search drift becomes
impossible by construction rather than by a shared helper.

**Delivery is the server's.** `apps/web/app/api/chat/route.ts` writes a
`data-offer` part into the stream before merging the model's. It used to be a
tool the model could decline to call — tracked as `complied: false`. Under a
threshold gate that was a quality annoyance; under randomization it is a
measurement leak. **This does not change who starts a session:**
`POST /api/chat/sessions` is still the only writer.

**Also in PR2:** `intervention_veto` as a real gated `Feature`,
`/admin/decisions` replacing `/admin/suggestions`, the reward-accrual cron, the
IDOR gap on `/api/chat/sessions` closed, `intensityPenalty`'s hand-set 0.08
nudge deleted (intensity is a feature now).

### PR3 — learning

- **`bayes.ts`** — conjugate Bayesian linear regression, hand-rolled Cholesky.
  Closed form, so no learning rate, no epoch count, and no run that quietly
  produces different weights than yesterday's on the same data.
- **`ope.ts`** — cross-fitted doubly-robust off-policy evaluation, folds split
  by person, cluster-robust paired standard errors, weight clipping and
  diagnostics.
- **`training.ts`** — turns stored `DecisionPoint` rows back into `OpeRow`s.
- **`PolicyTrainingRun`** + `packages/db/src/queries/policy-training.ts`.
- **`decide.ts`** (in `apps/web/src/features/api/cron/policy-training/`) — the
  promotion rule, pure, 13 tests.
- **`train.ts`** — the orchestration, shared by the cron and the admin button.
- **`/api/cron/policy-training`** at 05:15 UTC, plus
  `/api/admin/policy/{train,promote,revert}`.
- **`/admin/decisions`** grows a Learning section; `/admin/operations` grows
  "Train policy now" and "Revert policy version".

---

## Load-bearing decisions

The things that would be easy to "simplify" wrongly. Each is also documented
next to the code it governs.

### The reward must be defined for staying quiet

```
R =  0.35 · started
  +  0.25 · completed
  +  0.30 · clamp(relief / 10)          ← PracticeRating, pre − post
  +  0.10 · clamp(−Δ vulnerability)     ← the free proximity proxy
  −  0.15 · dismissed
  −  burden(dosage)                     ← quadratic, charged only to an offer
```

**Every term is observable when we stayed quiet.** That is the property making
this a JITAI reward rather than an engagement metric. A conversion rate is only
defined on turns where an offer was made, so it can compare one offer against
another but never offering against silence — which is the decision actually
being made on every turn.

**If a proposed new term cannot be observed on the null arm, it does not belong
in the reward.**

**Missing is not zero.** An unmeasured component contributes 0 *and* is named in
`unmeasured`.

**The proximity term is a proxy with a stated kill condition:** correlate it
against measured `relief` on decisions that have both, and if the correlation is
null, **remove the term rather than reweighting it**. This is PR4 work.

### The action is the arm *drawn*, not the offer delivered

A vetoed decision drew a technique and delivered nothing. Scoring the delivered
action would make its probability unidentifiable: P(nothing delivered) includes
every arm the veto would have blocked, and the veto only ever ran on the one
that came up. The check is deterministic given state and arm and sits downstream
of the choice, so it belongs to the environment.

`training.ts` deliberately does **not** read `DecisionCandidate.wasChosen` for
this — that column records what was *delivered*, and is false on every row a
veto touched.

### Folds split by person; errors clustered the same way

Two decisions from one conversation are not independent draws, and a model that
has seen someone's other turns predicts their held-out ones too well. Do not
"simplify" either half: an unclustered error bar shrinks with the turn count and
reports precision that describes correlated turns rather than people.

### The promotion margin is a paired contrast

Both policies are scored on the same rows, so their estimates are strongly
correlated and the shared variation cancels in the difference. Combining
`candidateStdErr` and `activeStdErr` in quadrature would inflate the error bar
on the one quantity the rule reads — and a promotion rule that can never fire is
a learner that never learns. `differenceStdErr` is stored for this reason and is
**not** recoverable from the other two columns.

### `learningEnabled` is read last in the promotion rule

A run that says "the candidate cleared 2.4 standard errors but learning is off"
tells an operator there is a decision waiting for them; one that short-circuits
on the switch tells them nothing. Every refusal that could not have been fixed
by flipping the switch fires before it.

### The clip is part of the policy

`clipDistribution` bisects for the additive shift whose clamped sum is 1. Do
**not** "simplify" it to clip-then-renormalise — that does not converge; it
oscillates forever on `[1, 0, 0]` with a ceiling of 0.8, and a test pins that
down.

### The veto runs after the draw

`MIN_CHARGE_MILLICREDITS` bills a whole credit per call regardless of size, so a
per-turn classifier would spend a free-tier account in twenty turns. Running
after the draw means it is paid for only when something is about to be offered —
and because reaching it spends a slot from the day's budget, vetoed or not, paid
calls per person per day are bounded by `maxOffersPerDay` rather than by
traffic. **Do not move it earlier.**

### `-1` means no measurement and must never be read as a value

`measured()` in `features.ts` zeroes it before it reaches a linear model,
because `-1` times a coefficient is a *negative measurement* — an absence
pushing the score in a definite direction.

### Database-enforced invariants

Seven, because each is a mistake that would otherwise be silent:

1. An available decision carries a propensity; an unavailable one carries a
   reason and no propensity.
2. A propensity is never 0 or 1.
3. Only a technique offer — or a veto — names a technique.
4. One turn, one decision (`turnId` unique).
5. A promoted training run names its candidate, carries its margin, and had
   `learningEnabled` true.
6. A non-promoted training run carries a `blockingReason`.
7. **At most one `active` `PolicyVersion`**, as a partial unique index.
   Consequence for both write paths: **retire before activating** — reversing
   the two statements trips the index inside the transaction.

### A promotion and the run justifying it are one transaction

Both orders of two separate writes lose something unrecoverable — promote-then-
record leaves a policy in service with nothing explaining why, record-then-
promote leaves a row claiming a promotion that never happened.
`recordTrainingRun` takes an `activatePolicyVersionId` and composes
`activateWithin` into its own transaction; that helper takes a client rather
than the global one so there is never a second copy of "retire the old, activate
the new".

### Three kinds of setting, owned three ways

- **`RetrievalConfig`** has a ground truth (53 labelled cases), so
  `minMatchSimilarity` is swept nightly within guardrails.
- **`PolicyConfig`** is safety and cost — no numeric optimum, so migration-only,
  except `learningEnabled`, which is a switch because a bad policy must be
  stoppable in the time it takes to click.
- **Preferences** are learned into a `PolicyVersion` and not configured at all.

---

## What is deliberately not built

- **`learningEnabled` is off.** The active version is a hand-specified
  uninformative prior — deliberately not a reconstruction of the thresholds this
  replaced, since reproducing them would spend the cold start confirming the
  behaviour being replaced. Training runs, evaluates and records what it would
  have done; nothing it produces reaches anyone until the switch is on.
- **No simulator.** Reward weights are a considered first guess. The promotion
  rule is unit-tested against numbers, not against a world where the right
  answer is known end to end. **This is the largest remaining gap.**
- **The proximity proxy is unvalidated.** See its kill condition above.
- **Full pooling only** — one model for everybody, no per-person random effects.
  Correct at hundreds of decisions a day; the clustered standard errors are the
  part of a mixed-effects treatment that actually matters for the promotion
  decision.
- **The `opportunity` cue family has no cues authored yet.** The column, the
  query and the state feature are all there, so that proximity reads as
  unmeasured — the honest value for an index with none. Writing them is an
  authoring act, not a code change.
- **The embedding model is still the hardcoded `TECHNIQUE_EMBEDDING_MODEL_ID`.**
  Moving it to `RetrievalConfig.embeddingModelId` is PR4.

---

## PR4 — what is left

### 1. The policy simulator (`evals/src/policy/**`) — the priority

A scripted world with a known-correct answer, so the whole loop can be tested
end to end rather than in pieces.

- Baselines: **always-offer, never-offer, uniform-random**. The learned policy
  must beat all three on simulated reward.
- **Today's threshold gate is deliberately not a baseline** — beating it would
  prove nothing about whether the reward is right, and treating it as a bar to
  clear is how the old behaviour creeps back in.
- Must run with no credits and no model turn, CI-safe.
- Add a `policy` script to `evals/package.json` (and note the `validate`-not-
  `test` naming trap above).
- What it exists to correct: the reward weights, and whether the promotion rule's
  floors are set anywhere near right.

### 2. Validate the proximity proxy against `relief`

Correlate the `−Δ vulnerability` term against measured `relief` on decisions
carrying both. **If the correlation is null, delete the term** rather than
reweighting it. A proxy nobody checks is how a system ends up optimising
something adjacent to what it meant.

### 3. Admin-GUI embedding-model config

`TECHNIQUE_EMBEDDING_MODEL_ID` → `RetrievalConfig.embeddingModelId`, selectable
at `/admin/operations`. The infrastructure already exists and is why this is
safe: `cueEmbeddingSourceHash` folds the model id into the hash, so a swap marks
every cue stale automatically, and `embedStaleCues` heals it.

Two guardrails, both server-enforced:

- **Dimension lock.** `TechniqueCue.embedding` is `vector(1536)`. Only
  same-dimension models may be selected; the GUI offers an allowlist rather than
  the whole Gateway catalogue, validated server-side on save.
- **Stated cost, immediate remedy.** The card names the effect ("all ~333 cues
  become stale; search returns less until re-embedded; about a cent") and offers
  to re-embed in the same action rather than leaving it to the 03:15 cron.

Query-side embeddings (`embedQuery`) must read the same config, so the probe and
the index can never end up in different vector spaces — the failure mode that
would otherwise be invisible.

---

## Preview verification checklist

Not yet done — the branch has not been exercised by a human against a running
deployment. Per `AGENTS.md`, verify in preview rather than standing up local
infrastructure.

1. Confirm the Vercel build and the migration against the fresh Neon branch.
2. Seed and embed in one command:
   `pnpm --filter @repo/ai exec tsx --conditions react-server scripts/seed-content-and-embed.ts`
3. Hold a conversation covering four shapes: sustained distress, pure logistics,
   an opportunity moment ("things are okay, I want to keep it that way"), and a
   crisis-adjacent turn.
4. `/admin/decisions` must show a row per turn including unavailable ones with a
   reason; every propensity inside `[0.05, 0.95]`; **both arms represented on
   comparable states** — this is the single check that the randomization is
   real; zero decision points on the crisis turn; veto calls ≤ `maxOffersPerDay`.
5. Reload mid-thread — the injected card must still be there (it is a persisted
   part), and must not appear in paged-in scrollback.
6. Tap through: card → session → pre rating → practice → post rating →
   `session_complete`. Check `InterventionOffer.outcome = started`, both
   `PracticeRating` rows, `wasChosen` on the right candidate. Then tap "Not for
   me" on another offer and confirm `dismissed` plus the cooldown taking effect.
7. Run `reward-accrual` manually; confirm a row matures with sane components and
   that a decision whose window is still open stays `pending`.
8. `POST /api/admin/policy/train`; confirm a `shadow` `PolicyVersion`, a
   `PolicyTrainingRun` with a `blockingReason` of insufficient rows, and **no
   promotion**.
9. **The contamination check:** confirm `getCheckinTrend` and
   `computeEarlyWarning` return the same values before and after a session with
   ratings.
10. At `/admin/models`, reassign `intervention_veto` to a different preset and
    confirm the next offering turn's `LlmUsage` carries the new
    `modelPresetId`/`marginPercentAtCall`. Confirm a non-safety-reviewed model
    is refused.
11. **The wrong-event fix:** call `techniques_get` and confirm **no**
    `TechniqueUsage` row and no `usageCount` change; then complete a session and
    confirm both.

**Rollback:** `learningEnabled: false` freezes the active policy without a
deploy; `/admin/operations` → "Revert policy version" reactivates the previous
one. The hand-specified `fixed` policy remains a valid terminal state, so the
product never depends on the learner working.

---

## Where the documentation lives

| Concern | File |
|---|---|
| The walkthrough — what happens on a turn, and why each piece is shaped that way | [`docs/architecture/jitai.md`](../architecture/jitai.md) |
| Retrieval — how a score is produced from the cue index | [`docs/architecture/technique-retrieval.md`](../architecture/technique-retrieval.md) |
| Terse rules an agent must not break, deciding side | [`.agents/rules/ai/jitai.md`](../../.agents/rules/ai/jitai.md) |
| Terse rules, storage side | [`.agents/rules/db/decision-layer.md`](../../.agents/rules/db/decision-layer.md) |
| The two decision-layer crons | [`.agents/rules/web/crons-decision.md`](../../.agents/rules/web/crons-decision.md) |
| The two retrieval crons | [`.agents/rules/web/crons-retrieval.md`](../../.agents/rules/web/crons-retrieval.md) |
| Why `state` carries a 90-day clock | [`docs/decisions/decision-point-privacy.md`](../decisions/decision-point-privacy.md) |
| Its predecessor, which this extends | [`docs/decisions/technique-offer-privacy.md`](../decisions/technique-offer-privacy.md) |

If a rule file and an architecture doc disagree, **the rule file wins** — it sits
next to the code it governs.

**Rule-file size limit:** Antigravity silently truncates a nested `AGENTS.md`
past ~12,000 characters. Root `AGENTS.md` sets a ~10,000-character re-split
threshold. `.agents/rules/ai/jitai.md` is at ~9,000 and
`.agents/rules/web/crons.md` at ~9,100 — both close. Adding to either means
re-splitting, as was already done once when the decision-layer crons moved out
of `crons.md`.

---

## Mistakes already made, so they are not made again

Kept because each cost a turn or would have shipped a silent defect.

- **`clipDistribution` never converged.** Clip-then-renormalise oscillates
  forever on `[1, 0, 0]` with a ceiling of 0.8. Caught by a test. Now bisection
  on an additive shift.
- **Spacing counted across a sleep gap** — someone whose last turn yesterday was
  an offer opened today already inside a cooldown. Both budget checks are now
  scoped to today.
- **`-0` in feature vectors** from `0 * -0.2`: numerically zero but not
  `Object.is`-identical to it, which is a trap for anything comparing two stored
  vectors. Fixed with a `whenOffering()` conditional in the code, not in the
  test.
- **`Prisma.DbNull` is required** to null a nullable Json column; a plain `null`
  means the JSON value `null`.
- **`server-only` broke a web unit test** — the `@repo/ai/jitai` barrel pulls in
  `decide.ts`/`veto.ts`. Fixed with a narrow `@repo/ai/jitai/reward` subpath
  export, documented in `.agents/rules/ai/subpath-exports.md`. Same class of fix
  as `@repo/ai/insights/kinds`.
- **Migration column-default drift** — hand-written SQL gave `updatedAt` a
  `DEFAULT CURRENT_TIMESTAMP` that `@updatedAt` does not want. Caught by
  `prisma migrate diff`; always run it after hand-editing a migration.
- **Blunt regexes broke files twice.** Prefer anchored, verified edits; grep
  after each step.
- **A verification script created a second `active` `PolicyVersion` by hand**
  within minutes of existing. That is why invariant 7 above is now a database
  index rather than a convention.
- **`pnpm --filter evals test` runs nothing and exits 0.** The script is
  `validate`.
- **Prisma 7 CLI flag changes:** `migrate diff` takes `--to-schema`, not
  `--to-schema-datamodel`, and has no `--shadow-database-url`.
  `migrate reset --force` still cannot detect a TTY here — recreate the
  throwaway container instead.

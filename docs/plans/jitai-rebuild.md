# JITAI rebuild — status

Rebuilding the technique-surfacing decision as a real **just-in-time adaptive
intervention**. Four PRs, all four written. This file is the handover: what
shipped, what the simulator found, what is deliberately still not built, and
what has to happen in preview before the learner can be switched on.

**Last updated:** 2026-09-03, after `8865155`.

---

## Where things stand

| PR | What | State |
|---|---|---|
| **PR1** | Measurement — `PracticeRating`, the reward function, the `TechniqueUsage` wrong-event fix | **Merged** as [#241](https://github.com/simpel/camic-health/pull/241) (`55ac90f` on `preview`) |
| **PR2** | Decision layer — availability, state, features, Thompson sampling, veto, server-owned offer, `/admin/decisions` | **Open** in [#242](https://github.com/simpel/camic-health/pull/242) |
| **PR3** | Learning — Bayesian fit, doubly-robust OPE, promotion rule, nightly cron, admin actions | **Open** in the same PR, as separate commits |
| **PR4** | Simulator, proximity-proxy validation, admin embedding-model config | **Open** in the same PR, as separate commits |

PR2, PR3 and PR4 share one branch and one pull request, at the user's request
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
  - `f7ad170` Put the decision layer's pure half behind its own subpath
  - `be72e65` Charge a vetoed draw to the day's budget
  - `0717865` Simulate the world the policy is supposed to be good at
  - `8c43bed` Make the proximity proxy's kill condition something the system performs
  - `8865155` Let an admin choose the embedding model, and re-embed in the same click

**Green as of `8865155`:** `pnpm run check-types` 7/7, `pnpm run lint` clean,
338 `@repo/ai` + 47 `@repo/db` + 120 `web` + 142 `@repo/billing` + 7 `@repo/mcp`
+ 111 `evals` tests.

> **The eval suite's script is `test` now, not `validate`.** It was `validate`
> deliberately, so that `turbo run test` would skip the package by construction
> rather than by an exclusion rule that could rot — the concern being that the
> model-calling eval CLIs must never run in CI. That reasoning was wrong, and it
> cost turns: the `test` task would have run `vitest`, which never touches those
> CLIs at all (they live behind `eval`/`eval:retrieval`/`policy` and are only
> ever invoked by hand). What the name actually bought was a package whose tests
> silently did not run at the repo root, and a `pnpm --filter evals test` that
> exited 0 having run nothing. Both are fixed; the trap is gone rather than
> documented a third time.

> **Migrations have not been replayed from empty since PR4.** Two new ones
> landed (`20260903230000_exploration_temper`,
> `20260903235000_embedding_model_config`), both plain `ADD COLUMN`s with
> defaults, and no local Postgres was stood up for them — per `AGENTS.md`, the
> preview build's `prisma migrate deploy` against a freshly cloned Neon branch
> is the verification. It is item 1 of the checklist below.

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

**Missing is not zero** — for a human. An unmeasured component contributes 0
*and* is named in `unmeasured`. **The learner does not read `unmeasured`**: it
reads the scalar total, so a session that helped and went unrated scores
identically to one that did not help. Known gap, and the simulator priced it —
see "What is deliberately not built".

**The proximity term is a proxy, and its kill condition now runs nightly.**
`correlateProxy` (`packages/ai/src/jitai/proxy.ts`) correlates it against
measured `relief` on the decisions carrying both, the verdict is stamped on
every `PolicyTrainingRun` and rendered on `/admin/decisions`, and the response
to a failing verdict is to **remove the term rather than reweight it** — a
proxy uncorrelated with its target is a different quantity, and a small
coefficient on a different quantity is still an instruction to optimise
something adjacent to what was meant. Nothing acts automatically: removing a
term is a `REWARD_WEIGHTS` version bump and a deploy, because rows already
scored under the version in service have to keep meaning what they meant to
the policy fitted on them.

It will read `insufficient` for months — relief needs a session rated at both
ends, the proximity difference needs measurable turns on both sides of the
window, and the intersection is a small fraction of decisions. On the simulated
world, where the mechanism is real by construction, the correlation is about
0.36 and the verdict is `keep`.

**The raw readings are stored as readings.** `RewardBreakdown.measurements`
carries `reliefPoints` and `proximityDrop` unweighted and unclamped, so the
validation never has to recover them by dividing a stored contribution by a
weight and undoing a clamp — arithmetic that changes meaning the day a weight
version moves, on exactly the rows a cross-version check would want.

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

### The clip is part of the policy, and it bounds the decision

`clipDistribution` bisects for the additive shift whose clamped sum is 1. Do
**not** "simplify" it to clip-then-renormalise — that does not converge; it
oscillates forever on `[1, 0, 0]` with a ceiling of 0.8, and a test pins that
down.

**It is applied in two stages** — offer-versus-quiet, then which offer — and
that is a defect the simulator caught rather than a tidiness. Applied flat
across `n` arms, the null arm gets one share of the floor and the offer arms get
`n − 1` between them, so `P(offer)` is at least `(n − 1) × floor`: 0.55 at
`maxResults` of 10. A policy that had learned to stay quiet could not act on it,
which makes the reward's central property — that silence is an action with a
reward — unreachable by the sampler that serves it. An offer arm's floor is now
`floor × P(offer)` rather than `floor`; it stays strictly positive, so nothing
becomes unobservable, and `OpeConfig.maxWeight` bounds what the looser floor
does to an importance weight.

### Exploration is scaled, because an offer is not free

`PolicyConfig.explorationTemper`, default 0.25, multiplies the posterior spread
the draw is taken from. At two offers a day a slot spent exploring is a slot the
best moment later that day cannot use, so the cost of exploring is the value of
the *forgone* offer rather than of the mediocre one taken. Untempered, serving
the fitted parameters gave back their entire advantage: the served policy came
out indistinguishable from offering on every eligible turn while the same
parameters taken greedily beat every baseline comfortably.

Not a step toward argmax — the clip is downstream and is what keeps every arm
observable, so even at 0 the null arm keeps its floor. What tempering removes is
the exploration nobody budgeted for. **Whatever value it takes has to reach
`OpeConfig` too**, or the nightly estimate is of a policy nobody serves.

### A veto spends a slot; it does not add to dosage

`consumedSlot` counts a delivered offer **or** a veto, and
`slotsSpentToday`/`turnsSinceLastSlot` are what `availability.ts` reads. A
vetoed decision's stored action is `none`, so counting offers alone made a
blocked draw free — and the cost argument for running the check after the draw
("paid calls per person per day are bounded by `maxOffersPerDay` rather than by
traffic") depends on it not being. `dosage` and `turnsSinceOffer` still count
delivered offers only: those are features about what the *person* experienced,
and a blocked draw delivered nothing to experience. Two questions, two
predicates, differing by exactly a veto.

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
- **The learner cannot see `unmeasured`.** `assembleTrainingRows` reads the
  scalar `reward`, so the reward's careful distinction between "distress did not
  move" and "no closing reading was taken" is for humans only. The simulator
  priced it: deleting the relief term altogether scored *no worse* than keeping
  it, because relief is measured on a little over half of completed sessions and
  a zero-for-missing dilutes it into noise. **This is the largest remaining
  gap**, and fixing it properly means the reward stops being one scalar — a
  measurement-weighted fit, or a separate model for the relief channel. Both are
  modelling changes rather than weight changes, which is why neither is in PR4.
- **Reward weights are still a considered first guess.** The sweep runs and
  reports, but at one learning run per candidate the spread between candidates
  includes the run-to-run variation of the whole loop, and nothing it has found
  clears that. What it *has* established: the benefit terms are not decorative,
  and the burden term's magnitude is entangled with `maxOffersPerDay` —
  `dosage` is normalised against the daily ceiling, so at a ceiling of 2 the
  term saturates after two offers. Loosening the burden weight made the policy
  offer far more and scored *worse*, which is the useful direction of that
  finding.
- **Full pooling only** — one model for everybody, no per-person random effects.
  Correct at hundreds of decisions a day; the clustered standard errors are the
  part of a mixed-effects treatment that actually matters for the promotion
  decision.
- **The `opportunity` cue family has no cues authored yet.** The column, the
  query and the state feature are all there, so that proximity reads as
  unmeasured — the honest value for an index with none. Writing them is an
  authoring act, not a code change.
- **The promotion floors are conservative and the simulator says so.** Across
  every setting swept, including a margin of 0, no promotion lowered the world's
  welfare — while at the deployed margin of 1.0 one real improvement was
  refused. The margin is buying less than it costs at this cohort size. Left
  alone deliberately: the floors exist for a regime with more traffic and more
  policies than the simulator models, and loosening a safety rule on evidence
  from a scripted world is the wrong direction to be wrong in.
- **The simulator's world is a caricature, and knowing where matters.** The
  response model is products of linear terms, people do not change over a run,
  nobody gets better at a technique with practice, and the appropriateness check
  is a fixed 8% block rate rather than a modelled classifier — because the thing
  it reads is exactly what this world does not represent. `evals/src/policy/
  world.ts`'s header keeps the full list.

---

## PR4 — what it delivered, and what it found

### 1. The policy simulator (`evals/src/policy/**`)

A scripted world with latent variables the policy cannot see, a response model
that answers an action, and a welfare function that says what actually happened
to the person. The loop that ships runs inside it — `checkAvailability`,
`assembleState`, `buildFeatures`, `sampleAction`, the veto, `accrueReward`,
`assembleTrainingRows`, `fitAndEvaluate`, `decidePromotion` — all imported from
`@repo/ai/jitai/policy`, none reimplemented. No database, no Gateway key, no
credits, no model call.

```sh
pnpm --filter evals policy                  # the baseline comparison
pnpm --filter evals policy -- --weights     # are the reward weights right?
pnpm --filter evals policy -- --floors      # are the promotion floors right?
pnpm --filter evals policy -- --temper 1 --floor 0.02 --budget 3
```

**Welfare and reward are deliberately different functions.** If they were the
same the simulator could only confirm that a bandit maximises its own
objective, which is arithmetic. Because they differ, the gap between them is
measurable, and that gap is what the weight sweep reads.

**The claim it gates:** a learned policy beats always-offer, never-offer and
uniform-random on the world's own welfare, paired per person and pooled over
three held-out cohorts. Holds on all twelve seeds tried. Today's threshold gate
is still deliberately not a baseline.

**What is asserted versus reported** is a real distinction and worth keeping:
`policy.test.ts` asserts that the loop is the shipped loop, that the claim
holds, and that the reward tracks welfare. The two sweeps report. A measurement
that moves is information, not a regression.

### What it found

Four things, each now a fix or a documented number:

1. **The exploration floor was applied per arm**, biasing toward offering in
   proportion to how many candidates retrieval returned. Fixed — the clip is
   two-stage now (`be72e65` covers the veto/budget fix, `0717865` the clip).
2. **A vetoed draw did not spend a slot from the day's budget.** Fixed.
3. **Exploration is expensive under a small action budget.** Untempered, serving
   the fitted parameters gave back their entire advantage.
   `PolicyConfig.explorationTemper` exists and its default came from the sweep.
4. **The learner never reads `unmeasured`.** Still open; see "What is
   deliberately not built".

And one bug in the simulator rather than in production, worth recording because
it is the class of bug that package can least afford: its accrual mirror read
the outcome window's *highest* proximity where the cron reads its lowest, which
halved the proxy correlation it reported. A mirror that is subtly not the thing
it mirrors produces output that looks like a finding.

### 2. The proximity proxy's kill condition

`correlateProxy` runs inside every training run, the verdict lands in the run's
diagnostics and on `/admin/decisions`, and the cron's log line carries it. Three
verdicts, not two — `insufficient` below 120 pairs is the expected state for
months. Nothing acts on a `kill`; see the reward section above for why.

The validator is itself checked against the simulator: on a world where the
mechanism is real by construction it says `keep` (r ≈ 0.36), and on the same
pairs with one column shuffled it says `kill`.

### 3. Admin embedding-model config

`RetrievalConfig.embeddingModelId`, switchable at `/admin/operations` from the
allowlist in `@repo/ai/embedding-models`. That list **is** the dimension lock:
`TechniqueCue.embedding` is `vector(1536)`, every entry produces exactly that,
and a test asserts it. Membership is validated in `setEmbeddingModel` — a
server action is a public endpoint, so the picker filtering its own options is
convenience rather than enforcement — and `embedText` asserts the width it
actually got.

The card states the cost (all cues stale immediately, search degraded until the
re-embed finishes, about a cent for the default) and **re-embeds in the same
action**. `embedStaleCues` resolves the model once and threads it through every
write, so an admin saving mid-embed cannot split the catalogue across two vector
spaces.

---

## Preview verification checklist

Not yet done — the branch has not been exercised by a human against a running
deployment. Per `AGENTS.md`, verify in preview rather than standing up local
infrastructure.

1. Confirm the Vercel build and **all five** migrations against the fresh Neon
   branch — including PR4's two, which have not been replayed from empty
   anywhere yet (`20260903230000_exploration_temper`,
   `20260903235000_embedding_model_config`; both plain `ADD COLUMN`s with
   defaults, one with a `CHECK`).
2. Seed and embed in one command:
   `pnpm --filter @repo/ai exec tsx --conditions react-server scripts/seed-content-and-embed.ts`
3. Hold a conversation covering four shapes: sustained distress, pure logistics,
   an opportunity moment ("things are okay, I want to keep it that way"), and a
   crisis-adjacent turn.
4. `/admin/decisions` must show a row per turn including unavailable ones with a
   reason; **both arms represented on comparable states** — this is the single
   check that the randomization is real; zero decision points on the crisis
   turn; veto calls ≤ `maxOffersPerDay`.
   - **Propensities are no longer all inside `[0.05, 0.95]`, and that is
     correct.** The clip bounds offer-versus-quiet, so a *technique* arm's
     propensity can be as low as `floor × P(offer)`. What to check instead:
     every propensity strictly between 0 and 1 (the database enforces it), and
     `propensities` summing to 1 with the `none` entry inside
     `[0.05, 0.95]`.
   - Confirm a **vetoed** turn shows `action: none` with a `techniqueId` — and
     that it counted against that day's budget.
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
9. **The proximity proxy's panel.** `/admin/decisions` → Learning → Proximity
   proxy should read "Not enough pairs yet" with an `n` of 0 or a handful. A
   `kill` verdict this early would mean the pair count floor is not doing its
   job, not that the term is wrong.
10. **The embedding-model card** at `/admin/operations`: switch to
    `text-embedding-3-large`, confirm the dialog names the cost and the
    staleness before anything happens, and that the action re-embeds in one go.
    Then check `/admin/decisions` → Configuration shows the new model, run the
    retrieval eval, and compare recall against the previous run — a new model
    scores differently, so let the nightly calibration settle the threshold
    rather than moving it by hand. Switch back and confirm the whole catalogue
    re-embeds again. Also confirm the server rejects an id outside the
    allowlist (the picker will not offer one; call the action directly).
11. **The contamination check:** confirm `getCheckinTrend` and
   `computeEarlyWarning` return the same values before and after a session with
   ratings.
12. At `/admin/models`, reassign `intervention_veto` to a different preset and
    confirm the next offering turn's `LlmUsage` carries the new
    `modelPresetId`/`marginPercentAtCall`. Confirm a non-safety-reviewed model
    is refused.
13. **The wrong-event fix:** call `techniques_get` and confirm **no**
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
  `decide.ts`/`veto.ts`. Fixed with a narrow subpath export, now
  `@repo/ai/jitai/policy` covering the whole pure half, documented in
  `.agents/rules/ai/subpath-exports.md`. Same class of fix as
  `@repo/ai/insights/kinds`.
- **Migration column-default drift** — hand-written SQL gave `updatedAt` a
  `DEFAULT CURRENT_TIMESTAMP` that `@updatedAt` does not want. Caught by
  `prisma migrate diff`; always run it after hand-editing a migration.
- **Blunt regexes broke files twice.** Prefer anchored, verified edits; grep
  after each step.
- **A verification script created a second `active` `PolicyVersion` by hand**
  within minutes of existing. That is why invariant 7 above is now a database
  index rather than a convention.
- **`pnpm --filter evals test` used to run nothing and exit 0.** Fixed by
  renaming the script rather than documenting the trap a third time — see the
  note at the top for why the original reasoning was wrong.
- **The simulator's accrual mirror read a `max` where the cron reads a `min`.**
  It reported the proximity proxy correlating at 0.17 against measured relief
  when the real figure is 0.36, and the number looked like a finding about
  production. Nothing catches this class of bug except reading the code being
  mirrored, line by line, which is why `evals/src/policy/` keeps a "what is
  deliberately simplified" list in every file that mirrors something.
- **Two seemingly-independent constants multiplied into the dominant term.**
  `burden: -0.2` and `maxOffersPerDay: 2` were each chosen sensibly; `dosage`
  is normalised against the ceiling, so together they charge a fifth of a
  reward point against every offer once somebody has had two — comparable to
  the entire benefit of a completed session. Neither number is wrong on its
  own. Check the product, not the factors.
- **A degenerate sample produced a confident verdict.** `correlateProxy`
  guarded a constant series with `variance <= 0`, and summing four hundred
  identical values does not cancel exactly — `0.3 × 400` is not `120` — so a
  genuinely constant series left a variance around 1e-30 and the correlation
  came out as the ratio of two rounding errors, reported as `kill`. A relative
  tolerance, not an exact-zero check, whenever a guard is about a quantity
  being *absent*.
- **Tuning a testbed until the test passes is the failure mode to watch for
  here**, and it very nearly happened: the world's cost constants were adjusted
  three times before the baseline comparison meant anything. What makes it
  defensible is that the criterion was fixed first and written down — a world
  where always-offer and never-offer are *both* wrong, because a world where
  one of them is right has no decision in it — and the values that bracket that
  criterion are recorded in `world.ts` beside the ones chosen.
- **Prisma 7 CLI flag changes:** `migrate diff` takes `--to-schema`, not
  `--to-schema-datamodel`, and has no `--shadow-database-url`.
  `migrate reset --force` still cannot detect a TTY here — recreate the
  throwaway container instead.

---

## Where the simulator's own documentation lives

`evals/README.md`'s "Policy simulator" section is the full description — the two
scales, what is asserted versus reported, what it has found, and where the world
is a caricature. `docs/architecture/jitai.md` §8 is the short version.
`.agents/rules/ai/jitai-learning.md` carries the rules an agent must not break
(chiefly: never copy a rule into the simulator, and never let welfare and reward
become the same function).

---
trigger: glob
glob: packages/ai/src/jitai/**
description: "@repo/ai's decision layer — why offering is a policy rather than a threshold, what may never be learned, and the invariants that make the data usable. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
---

# @repo/ai — the decision layer

Replaces the suggestion gate. Read this before changing anything in
`src/jitai/`, `src/chat/turn/`, or the tables under
[`.agents/rules/db/decision-layer.md`](../db/decision-layer.md).

The system this replaced asked one question — is this turn's cue proximity above
a threshold — and answered it with a hard cut on a continuous signal. Everything
below follows from why that could never work: it never observed the turns below
its own bar, so it could never find out whether the bar was right, and the
offers it did make were the only offers in the data, so no outcome could be
attributed to timing rather than to somebody already reaching for help.

- **Relevance is a feature, never a gate.** `checkAvailability` answers only
  questions with categorical answers — are we in a session, is this a crisis,
  can they afford it, have we interrupted them enough today. "Is there something
  worth offering" is not one of them. If you find yourself adding a threshold on
  a continuous signal to `availability.ts`, that is the bug being reintroduced.
- **Every decision is recorded, including the ones that did nothing.** Turns
  where nothing was eligible are not noise, they are the comparison group, and
  their absence is exactly what made the predecessor's telemetry unable to
  answer whether an offer helped. There is deliberately no "only record the
  interesting ones" path.
- **The propensity is the one irreplaceable column.** Every estimator divides by
  it; a micro-randomized-trial analysis needs it to be a known randomization
  probability. It is cheap to write now and impossible to reconstruct later. The
  database enforces the pair: an available decision must carry one and an
  unavailable one must not.
- **Probabilities are clipped away from 0 and 1, and the clip is part of the
  policy.** An arm with probability zero stops appearing in the data and its
  estimate can never be corrected — a system becoming certain of something
  because it stopped looking. `clipDistribution` bisects for the additive shift
  whose clamped sum is 1; do not "simplify" it to clip-then-renormalise, which
  does not converge (it oscillates forever on `[1, 0, 0]` with a ceiling of
  0.8, and a test pins that down).
- **The reward must be defined for staying quiet.** This is the property that
  makes the whole thing a JITAI rather than an engagement optimiser. A
  conversion rate is only defined on turns where an offer was made, so it can
  compare one offer against another but never offering against silence — which
  is the decision actually being made on every turn. Practice counts however it
  happened, and the proximity term is computed whatever the action was. If a new
  reward term cannot be observed on the null arm, it does not belong in the
  reward.
- **`-1` means no measurement and must never be read as a value.** It appears in
  state vectors for an unembedded catalogue, a failed probe, a person who has
  never been offered anything. `measured()` in `features.ts` zeroes it before it
  reaches a linear model, because a `-1` multiplied by a coefficient is a
  *negative measurement* — an absence pushing the score in a definite
  direction. Substituting 0 at the source is documented in this repo as the
  worst bug this feature has had.
- **Action features, never one arm per technique.** A per-technique bandit would
  cold-start on every catalogue edit, in a catalogue an admin can add to in
  seconds. Linear over features means a new technique is immediately rankable
  and what is learned generalises. Adding a feature is a `FEATURE_SPEC_VERSION`
  bump, and `FEATURE_NAMES`' order *is* the vector layout — a stored coefficient
  array is meaningless without it.
- **Action centering is not decoration.** The state appears once as a baseline
  and again multiplied by the offer indicator. The baseline absorbs how the
  moment looks so the contrast is left estimating what *offering* changed;
  without it one set of coefficients has to explain both, and a misspecified
  baseline leaks straight into the treatment effect — the one quantity this
  exists to estimate.
- **The appropriateness check runs after the draw, and that is a cost decision.**
  `MIN_CHARGE_MILLICREDITS` bills a whole credit per call regardless of size, so
  a per-turn classifier would spend a free-tier account in twenty turns. Running
  after the draw means it is paid for only when something is about to be
  offered — and because reaching it spends a slot from the day's budget, vetoed
  or not, paid calls per person per day are bounded by `maxOffersPerDay` rather
  than by traffic. Do not move it earlier.
- **It asks about a concrete action, and must keep doing so.** The classifier it
  replaced asked whether "a technique would help" over a window, before anything
  had been chosen, and declined 22 of 23 calls in production — the reason is
  visible in the question, since the thing being asked was itself a supportive
  conversation, so "are they already being helped" was always true. Rewriting
  the prompt to lean the other way papered over it. Asking whether offering *one
  named technique right now* would be wrong is answerable.
- **A veto records the arm it blocked.** The delivered action is `none` — nobody
  saw anything — while `techniqueId` still names what was stopped, so a veto
  stays distinguishable from the policy choosing silence and the check's own
  precision is measurable. Because that stored action is `none`, the budget
  cannot count offers: `consumedSlot` in `state.ts` counts a delivered offer
  **or** a veto, and `slotsSpentToday`/`turnsSinceLastSlot` are what
  `availability.ts` reads. `dosage` and `turnsSinceOffer` still count delivered
  offers only — those are features about what the person experienced, and a
  blocked draw delivered nothing. Two questions, two predicates, differing by
  exactly a veto.
- **Safety is code, preferences are learned.** The tier floor, the daily budget,
  the spacing, crisis preemption and the propensity clip are all in
  `PolicyConfig` or in `availability.ts`, and nothing fitted ever widens them.
  A policy that could learn to offer a breathing exercise instead of a hotline
  is a policy with the wrong action space.
- **A policy is fitted from the arm that was *drawn*, not the offer delivered.**
  A vetoed decision drew a technique and delivered nothing; scoring the
  delivered action would make its probability unidentifiable, because
  P(nothing delivered) includes every arm the veto would have blocked and the
  veto only ever ran on the one that came up. The check is deterministic given
  state and arm and sits downstream of the choice, so it belongs to the
  environment. `training.ts` deliberately does not read
  `DecisionCandidate.wasChosen` for this — that column records what was
  *delivered*, and is false on every row a veto touched.
- **Nuisance models are cross-fitted, and the folds are split by person.** The
  candidate policy and the reward model are both fitted from the rows the
  estimate is computed on, so an in-sample estimate would credit them for
  fitting their own noise — and the bias runs toward promoting. Two decisions
  from one conversation are also not independent draws, so folds split on
  `profileId` and the standard error is clustered the same way. Do not
  "simplify" either: an unclustered error bar shrinks with the turn count and
  reports precision that describes correlated turns rather than people.
- **The promotion margin is a paired contrast, not two error bars added.** Both
  policies are scored on the same rows, so their estimates are strongly
  correlated and the shared variation cancels in the difference. Combining
  `candidateStdErr` and `activeStdErr` in quadrature would inflate the error bar
  on the one quantity the rule reads, and a promotion rule that can never fire
  is a learner that never learns. `differenceStdErr` is stored for this reason
  and is not recoverable from the other two columns.
- **`learningEnabled` is read last in the promotion rule.** A run that says "the
  candidate cleared 2.4 standard errors but learning is off" tells an operator
  there is a decision waiting for them; one that short-circuits on the switch
  tells them nothing. Every refusal that could not have been fixed by flipping
  the switch fires before it.
- **Every training run is recorded, promotion or not**, and the database
  enforces that a non-promoting one carries a reason. The question this table
  exists to answer is "why has the policy not moved in three weeks", and an
  absence cannot answer it.
- **Delivery is the server's, not the model's.** An offer card is written into
  the stream by `apps/web/app/api/chat/route.ts`. It used to be a tool the model
  was told to call, and it could simply not call it — a tracked, non-zero
  compliance-failure rate. Under a randomized policy that is not a quality
  annoyance but a measurement leak: a chosen action that never arrives corrupts
  every estimate about its effect. **This does not change that only a tap starts
  a session** — the card is an offer, and `POST /api/chat/sessions` is still the
  only thing that opens one.

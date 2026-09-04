---
trigger: glob
glob: packages/ai/src/jitai/**
description: "@repo/ai's decision layer, learning half — how a policy is fitted, how it is evaluated off-policy, and what has to hold before it may be promoted. Split out of .agents/rules/ai/jitai.md; also loaded via packages/ai/AGENTS.md's import for Claude Code."
---

# @repo/ai — the decision layer's learning half

The deciding half is [`.agents/rules/ai/jitai.md`](./jitai.md) and the storage
half is [`.agents/rules/db/decision-layer.md`](../db/decision-layer.md). This
file is the part that turns recorded decisions into a policy: `bayes.ts`,
`ope.ts`, `training.ts`, `promotion.ts`, and the two crons in
[`.agents/rules/web/crons-decision.md`](../web/crons-decision.md).

One thing governs all of it. **Nothing here may be checked against production
data**, because a system whose learner is switched off produces no evidence
about its learner — and the counterfactuals these rules turn on (what a refused
candidate would have done, what different reward weights would have bought) are
not observable from logged data at any sample size. That is what the policy
simulator in `evals/src/policy/` is for, and why its findings are cited below
rather than reasoned about.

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
- **The simulator runs the code that ships, and that is what makes it worth
  anything.** `evals/src/policy/` imports `@repo/ai/jitai/policy` — the real
  availability check, state assembler, feature map, sampler, accrual, row
  assembler, estimator and promotion rule. What it supplies is the two ends the
  product cannot have: a world that answers an action, and a welfare function
  that says what actually happened to the person. **Never copy a rule into it.**
  A second implementation of the promotion rule would be a calibration of a rule
  nobody serves, which is why that rule moved into this package rather than
  being duplicated. Anything the simulator needs must be pure and must be
  reachable from `./policy`.
- **Welfare and reward are different functions on purpose.** Welfare is the
  world's own accounting and nothing in the product can observe it; reward is
  `computeReward` over proxies. If a change makes them the same function the
  simulator stops being evidence and becomes arithmetic — it would only confirm
  that a bandit maximises its own objective.
- **A weight set arrives as a numbered version, never as loose weights.**
  `computeReward` takes a `RewardWeightTable` seam so the simulator can score a
  cohort under a candidate set; every production call site omits it. The
  invariant that survives is that a scored row names the version that scored it,
  so a candidate is a *prospective version* rather than an argument.
- **The `unmeasured` list is recorded and the learner does not read it.** Known
  gap, not an oversight to re-derive: `assembleTrainingRows` reads the scalar
  `reward`, so a session that helped and went unrated scores identically to one
  that did not help. The distinction the reward is careful about is currently
  for humans only. `docs/plans/jitai-rebuild.md` carries the follow-up.
- **The proximity proxy's kill condition is executed, not remembered.**
  `correlateProxy` runs inside every training run over the whole window's
  `rewardComponents`, and the verdict lands in the run's diagnostics and on
  `/admin/decisions`. Three verdicts, not two: `insufficient` below
  `MIN_PROXY_PAIRS` is the expected state for months and is not the same as
  `kill`. Two things not to collapse — a significant but tiny correlation is a
  `kill` (`MIN_PROXY_CORRELATION` is a floor on the *size*, because with enough
  rows any correlation clears zero), and a constant series is `insufficient`
  rather than `kill`, since an undefined correlation is not an absent one. The
  response to `kill` is a person removing the term in a new `REWARD_WEIGHTS`
  entry; nothing acts automatically, because a stored `rewardVersion` has to
  keep describing how its rows were scored.
- **The raw readings are stored as readings.** `RewardBreakdown.measurements`
  carries `reliefPoints` and `proximityDrop` unweighted and unclamped. Do not
  recover them from `terms` by dividing by a weight and undoing a clamp: that
  arithmetic changes meaning the moment a weight version moves, on exactly the
  rows a cross-version validation would want.


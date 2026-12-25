---
trigger: glob
glob: packages/db/**
description: "@repo/db's decision-layer tables — the four invariants the database enforces, what the two config rows own, and the retention clocks. Paired with .agents/rules/ai/jitai.md on the decision side. Also loaded via packages/db/AGENTS.md's import for Claude Code."
---

# @repo/db — the decision layer's tables

The storage half of what replaced the suggestion gate. The reasoning behind the
design is in [`.agents/rules/ai/jitai.md`](../ai/jitai.md); this is what the
schema enforces and why.

- **Four invariants are `CHECK` constraints, not conventions**, because each is a
  mistake that would otherwise be silent and unrecoverable:
  1. An **available** decision carries a propensity; an **unavailable** one
     carries a reason and no propensity. Every estimator downstream divides by
     that number, so a decision missing one is not a slightly worse row — it is
     an unusable one.
  2. A propensity is never 0 or 1. An arm that cannot occur cannot be corrected
     for.
  3. Only a technique offer — or a veto — names a technique.
  4. One turn, one decision (`turnId` is unique). A retried turn writing a
     second row would put two actions and two propensities against one outcome.
- **`DecisionCandidate` hangs off the decision, not the offer.** The arms that
  were *not* taken are what a different policy gets evaluated against, so they
  have to survive a decision to stay quiet. Hanging them off the offer would
  record the alternatives only on turns an offer was made, which is the same
  selection bias in a new place.
- **`state` holds scalars only** — no embeddings, no cue ids, no text. That is a
  privacy constraint before it is a modelling one:
  `docs/decisions/technique-offer-privacy.md` exempts per-turn telemetry from
  the 30-day clock *specifically because* each row was a single float, and names
  "enough per-turn scores against a known cue set to fingerprint a turn" as what
  would revoke that. A dozen mixed scalars is a judgement call rather than a
  clear pass, so the column carries its own 90-day clock — see
  `docs/decisions/decision-point-privacy.md`. Adding a vector, a cue id, or the
  turn's text to it moves the whole table under a different retention rule.
- **Two config rows, owned differently, and the split is the point.**
  `RetrievalConfig` is retrieval quality: it has a ground truth (53 labelled
  cases) so a nightly sweep tunes `minMatchSimilarity` within guardrails.
  `PolicyConfig` is safety and cost: how many times a day it is acceptable to
  interrupt someone is a decision, not an optimum, so it changes by migration —
  the one exception being `learningEnabled`, which is a switch rather than a
  number and exists because an unexpectedly bad policy has to be stoppable in
  the time it takes to click. Migration-only is not the same as arbitrary:
  `explorationTemper`'s default came from the policy simulator, because what
  *exploration* costs is measurable even in a world where what interruption
  costs is a judgement. Preferences are in neither: they are learned into
  a `PolicyVersion`. The single row these replaced mixed two auto-tuned floats
  in with six knobs only a deploy could move, and that asymmetry was the most
  load-bearing shape mistake in the old tuning loop.
- **A `PolicyVersion` is retired, never deleted.** Every decision point's
  `policyVersionId` has to stay resolvable forever, because a decision read back
  against parameters that no longer exist is uninterpretable. It is also what
  makes a revert a single write, and why `reverted` is a distinct status from
  `retired` — "a human stopped this" and "this was superseded" are different
  facts about the same row, and only one of them is a reason to distrust the
  next candidate that looks like it.
- **At most one `active` policy version, as a partial unique index.** Two would
  have `getActivePolicy` pick one by `activatedAt` and serve it silently, which
  reads as normal while attributing decisions to a version that was not making
  them. Consequence for both write paths: **retire before activating** —
  reversing the two statements trips the index inside the transaction.
- **`PolicyTrainingRun` has two `CHECK` constraints, and both encode the same
  idea as the four above: a record nobody can read back is worse than none.** A
  promoted run must name its candidate, carry the margin that justified it, and
  have had `learningEnabled` true — promoting with the switch off is a bug in
  the rule, and the database is the last place that can still say so. A
  non-promoted run must carry a `blockingReason`, because the question the table
  exists to answer is "why has the policy not moved", and there are several exits
  from the training path that would each have to remember on their own.
- **`differenceStdErr` is stored rather than derived.** It comes from per-person
  paired contrasts, and cannot be recovered by combining `candidateStdErr` and
  `activeStdErr`: the two policies are evaluated on the same rows, so their
  estimates are correlated and the shared variation cancels in the difference.
  Quadrature would give a wrongly wider answer for the one number the promotion
  rule reads.
- **A promotion and the run that justifies it are one transaction.** Both orders
  of two separate writes lose something unrecoverable — promote-then-record can
  leave a policy in service with nothing explaining why, record-then-promote can
  leave a row claiming a promotion that never happened. `recordTrainingRun`
  takes an `activatePolicyVersionId` and composes `activateWithin` into its own
  transaction; that helper takes a client rather than using the global one
  precisely so there is never a second copy of "retire the old, activate the
  new".
- **Training reads only rows it can interpret**, and each exclusion is a
  different fact: unavailable turns had no randomization, `pending` rewards
  would mostly measure how fast somebody taps, `void` ones are the accrual
  cron's counted exclusions, and a null `state` cannot be turned back into a
  feature vector. `TRAINING_WINDOW_DAYS` is pinned to
  `DECISION_STATE_RETENTION_DAYS` rather than chosen separately — a decision
  whose state has been purged is not a training row at all, so two windows would
  be two things to keep in step.
- **Three clocks, all in `/api/cron/offer-retention`.** Offer embeddings at 30
  days (matching the near-miss clustering window, so the analysis cannot
  silently narrow to whatever retention allows), decision state at 90, and
  unanswered offers swept to `ignored` at 7 — that last one is not retention but
  the thing that keeps every conversion denominator honest. All three take one
  `now`, because a run straddling midnight would otherwise apply two cutoffs.
- **Nothing was migrated out of the dropped tables**, and there was nothing to
  migrate: the gate telemetry had no propensities and no rewards, so there was
  no policy it could train and no estimate it could support. If you are ever
  tempted to reconstruct the old rows, that is why it cannot be done.
- **`RetrievalConfigAdjustment` is the renamed audit trail, not a new one.** Its
  rows are the record of every threshold actually written to production,
  including the ones the guardrails held back, which is exactly the history that
  makes the next threshold decision reviewable. Rows for the bar that no longer
  exists were deleted rather than relabelled — they were decisions about a
  different quantity.
- **`TechniqueUsage` means somebody practised something.** It used to be written
  by `getTechnique()`, i.e. whenever anything *read* a technique record, so the
  only outcome learner in the product was correlating mood against lookups.
  It is now written by `startPracticeSession` (new sessions only) and, at its own
  surface, by the MCP connector — where a lookup genuinely *is* practice
  starting, since it hands the full technique prompt to an assistant about to
  run it. Do not move it back onto a read.

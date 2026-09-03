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
  the time it takes to click. Preferences are in neither: they are learned into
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
  It is now written by `launchSession` (new sessions only) and, at its own
  surface, by the MCP connector — where a lookup genuinely *is* practice
  starting, since it hands the full technique prompt to an assistant about to
  run it. Do not move it back onto a read.

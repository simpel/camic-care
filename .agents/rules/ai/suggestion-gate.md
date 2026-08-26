---
trigger: glob
glob: packages/ai/src/chat/**
description: "@repo/ai proactive suggestions — who records and resolves a TechniqueOffer, why `proactive` can't be a tool argument, and the cue-proximity gate that replaced a hand-written word list. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
---

# @repo/ai — proactive suggestions & the gate

Two rules carry most of the weight here: a turn's own facts about itself are
never things the model gets to assert, and the gate decides by proximity to
the cue index rather than by any list of words. The second replaced this
feature's worst bug.

- **An offer is recorded by the tool, resolved by the route, and never by the
  model.** `techniques_search`'s `execute` writes the `TechniqueOffer` row and
  its candidates (it's the only place that has the ranked results and their
  winning cue ids), returns `offerId` on the tool output, and the card posts that
  back with whichever option is tapped; `POST /api/chat/sessions` is what marks
  the outcome. Writing the offer from `onFinish` instead would lose every offer
  belonging to a turn that failed after the tool ran, which biases conversion
  rates in the flattering direction. Both writes are best-effort — a missing
  analytics row must never cost someone their reply or their session.
- **`proactive` is the turn's fact about itself, not a tool argument.** Whether a
  search came from the suggestion gate or from someone asking decides whether
  `Technique.proactiveTier` restricts the results, and that is the mechanism
  letting the gate threshold sit low without offering trauma-processing work to
  someone who typed one anxious sentence. It's passed into `buildChatTools` from
  `thisTurnShouldSuggest` precisely so the model can't assert it. The one thing
  the model *can* set is `includeAllTiers`, described narrowly for when someone
  names that kind of work themselves — and its use is recorded on the offer so
  over-use is auditable rather than invisible.
- The suggestion gate's thresholds live in the `SuggestionPolicy` row, not in
  module constants — but nothing edits that row by hand anymore. `minProximity`
  and `minMatchSimilarity` are auto-tuned nightly, within guardrails, by
  `/api/cron/retrieval-calibration`; the rest of the row is code-owned and
  changes only by migration. `/admin/suggestions` is read-only status plus
  calibration history, and `/admin/operations` can revert the most recent
  applied change. When a threshold needs to move outside what the tuner would
  do on its own, that's a migration or a revert, not a form.
- **The gate decides by proximity to the cue index, never by a list of words.**
  `probeTurnProximity` embeds the turn and scores it against the same
  `technique_cue` vectors that answer the search, gated on
  `SuggestionPolicy.minProximity`. It used to be five affect categories of
  hand-written regexes, and that is the single worst bug this feature has had: a
  production thread spent ten turns on frustration and rumination, matched none
  of them, and no proactive offer was ever made in 41 evaluated turns. If you
  find yourself adding a phrase to a list so the gate notices something, the list
  is the bug — write a `TechniqueCue` instead, which improves the gate and the
  ranking in one move.
  - Two consequences worth not undoing. The probe applies the **same tier floor
    and cue gating** as the search that follows (`bestCueProximity` shares
    `allowedTiers`/`cueGate` with `searchTechniques`), so the gate cannot clear on
    a cue the search would then filter out. And a probe failure returns **null,
    not zero** — zero would read as "maximally irrelevant" on every turn during a
    Gateway outage, which is the same silent-nothing failure as the word list.
  - The bar is calibrated by `evals/src/retrieval`'s gate sweep, not by eye. That
    suite needs no model turn and no credits, which is the reason the gate is
    measurable at all now — a boolean regex could only ever be exercised through
    the metered chat suite, so it never was.

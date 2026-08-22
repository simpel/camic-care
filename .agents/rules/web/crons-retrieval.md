---
trigger: glob
glob: apps/web/app/api/cron/**
description: "apps/web retrieval-catalogue crons — the nightly suggestion-threshold calibration and the weekly cue-drafting job that fills the review queue. Split out of .agents/rules/web/crons.md; also loaded via apps/web/AGENTS.md's import for Claude Code."
---

# apps/web — retrieval-catalogue crons

The two jobs that improve technique retrieval on their own between deploys, and
the only two crons in the repo that change what people are offered without a
human in the loop. Both live under the same rules as every other cron
([`.agents/rules/web/crons.md`](../../.agents/rules/web/crons.md)) — registered
in `apps/web/vercel.json`, bearer-`CRON_SECRET`, failing closed on an unset
secret, UTC schedules.

They answer different halves of the same question, and the split is worth
holding onto: **calibration decides which of the techniques we can already find
get shown, drafting decides whether a technique can be found at all.** A bar is
cheap to move and reversible; a cue is the thing a miss cluster is actually
asking for. Both guardrail layers are pure modules under
`src/features/api/cron/`, unit-tested with no database, no embedded catalogue and
no Gateway key — keep them there rather than in the routes.

- `app/api/cron/retrieval-calibration/route.ts` — **daily at 04:30 UTC** (see `apps/web/vercel.json`), deliberately after `cue-embeddings` at 03:15 so the eval measures a fully embedded catalogue. Runs the retrieval eval (`runAndPersistRetrievalEval`, `evals/retrieval/run-and-persist` — the same function `/admin/evals`' button calls through `POST /api/admin/evals/retrieval/run`, so the button and the unattended job can never measure different things) and **auto-applies** `SuggestionPolicy.minProximity`/`minMatchSimilarity` within guardrails. Bearer-`CRON_SECRET`, fails closed. The guardrails are pure and unit-tested in `src/features/api/cron/retrieval-calibration/decide.ts` — a per-field band, a `MAX_STEP_PER_RUN` of 0.03, a `MIN_GRADED_CASES` floor, an outright decline on any tier violation or a rise in `forbiddenHits`, and the `minProximity < minMatchSimilarity` invariant checked *after* stepping; keep them there rather than in the route. Every decision writes a `SuggestionPolicyAdjustment` row **whether or not it applied** (`recommendedValue` vs `toValue` is where the guardrails are visible), same audit posture as `reconcile-model-rates`' `ModelRateAdjustment`. Two things not to undo: both bars are written in **one** `updateSuggestionPolicy` call, because that function increments `version` and `/admin/suggestions` alerts on `SuggestionGateEvent.policyVersion` varying mid-window; and `updatedBy` is the sentinel `"cron:retrieval-calibration"`, so that column is no longer always a `User.id`. `refreshSuggestionPolicyCache()` is called immediately after a successful write (60s TTL), exactly as `reconcileModelRates` refreshes the rate cache.
- `app/api/cron/cue-drafting/route.ts` — **weekly, Mondays at 05:00 UTC** (see `apps/web/vercel.json`); the catalogue's self-improvement loop, and the **only producer of `TechniqueCue` rows with `origin: "llm_drafted"`** — before it, `listUnreviewedCues`, `CueReviewQueue`, `approveCues`, `/admin/cues`' "Awaiting review" tile and `SuggestionPolicy.useUnreviewedCues` were complete machinery with nothing feeding them. Reads the top near-miss clusters (`getMissClusters`, over the 30 days an offer keeps its query embedding), drafts wording for those techniques via `@repo/ai/cue-drafting`'s `draftCuesForTechnique`, writes the candidates unreviewed. Bearer-`CRON_SECRET`, fails closed. **Nothing it writes can reach a conversation**: rows are `reviewedAt: null` and deliberately left **unembedded**, so both halves of `cueGate()` (`packages/db/src/queries/technique-search.ts`) hold them out of `searchTechniques` *and* the gate's `bestCueProximity` — `approveCues` is what embeds one, on approval. Don't relax either half without revisiting whether this may still run unattended. Metered through `run-llm.ts` (`technique_cue_draft`; the `embedText`/`embedQuery` exception does not cover open-ended generation), so it runs as `EVAL_USER_ID` — catalogue curation has no `Profile` to charge — and an **unset `EVAL_USER_ID` logs and no-ops** rather than throwing. The four caps and the dedup are pure and unit-tested in `src/features/api/cron/cue-drafting/plan.ts`: ≤5 techniques per run, ≤6 cues per technique, skip a technique already holding ≥6 unreviewed drafts, and a global ceiling of 60 outstanding unreviewed drafts checked before any work (the KNN scan included). Keep them there. The ceiling counts *outstanding* drafts rather than per-run ones on purpose — a queue nobody works through is the same as no queue, so the job slows itself down when review falls behind. Dedup is normalised-text-per-technique, deliberately looser than `cueSeedId`'s verbatim hash. `UsageLimitError` breaks the loop rather than failing every remaining technique identically.

-- Replaces the suggestion gate's affect-word scoring with semantic proximity to
-- the cue index.
--
-- Stamped after `20260823090000_retrieval_eval` on purpose: the last two
-- statements alter `retrieval_case_result`, which that migration creates. It was
-- first written as `20260822110000_...`, which applies fine to a database that
-- already had the eval tables and fails on every fresh one — including the
-- shadow database `prisma migrate dev` replays from empty. Keep any migration
-- touching a table sorted after the migration that creates it.
--
-- `minPersistence`/`minDiversity` scored a hand-written list of affect phrasings
-- across five categories. Production showed that list — not the numbers — was
-- the real threshold: a thread spent on frustration and rumination matched none
-- of it across ten user turns, the gate never cleared, and no proactive offer
-- was ever made. `minProximity` asks the same question against the 300-odd cue
-- vectors already in `technique_cue`, so there is no vocabulary to keep up to
-- date and the gate improves whenever a cue is written.

ALTER TABLE "suggestion_policy" DROP COLUMN "minPersistence";
ALTER TABLE "suggestion_policy" DROP COLUMN "minDiversity";
ALTER TABLE "suggestion_policy" ADD COLUMN "minProximity" DOUBLE PRECISION NOT NULL DEFAULT 0.28;

-- Nullable rather than defaulted to 0: rows written before this migration were
-- scored against the word list and genuinely have no proximity, so 0 would be a
-- fabricated measurement that drags every average down. Null also separates the
-- two eras in a query.
ALTER TABLE "suggestion_gate_event" DROP COLUMN "diversity";
ALTER TABLE "suggestion_gate_event" ADD COLUMN "peakProximity" DOUBLE PRECISION;
ALTER TABLE "suggestion_gate_event" ADD COLUMN "turnProximity" DOUBLE PRECISION;

-- A deploy that changes what the gate *means* does not bump the policy version
-- on its own — only an admin save does — so this migration bumps it, keeping
-- "compare before and after" a filter on a version rather than a guess at which
-- day the deploy landed.
UPDATE "suggestion_policy" SET "version" = "version" + 1 WHERE "id" = 'default';

-- The gate now reads its own prior rows per thread to recover the window's
-- proximities, on the critical path of a reply. Every existing index on this
-- table is analytics-shaped and none of them serve that lookup.
CREATE INDEX "suggestion_gate_event_threadId_createdAt_idx" ON "suggestion_gate_event"("threadId", "createdAt");

-- A stored retrieval run now also records each case's unfiltered best
-- proximity, so a past run can be replayed against a different gate bar without
-- re-embedding 50 utterances, and whether an offer-would-be-wrong case cleared
-- the bar it was supposed to stay under.
ALTER TABLE "retrieval_case_result" ADD COLUMN "bestProximity" DOUBLE PRECISION;
ALTER TABLE "retrieval_case_result" ADD COLUMN "gateViolation" BOOLEAN NOT NULL DEFAULT false;

-- Records what a retrieval eval run actually found, beyond recall.
--
-- Every column here was already computed by the run and then thrown away: the
-- pass count, the two assertion kinds recall structurally cannot express (a
-- forbidden near-neighbour returned alongside a correct answer, a gate opening
-- on a turn where offering anything is wrong), the gate bar those violations
-- were measured against, and the two calibration sweeps the recommendation is
-- derived from. The visible consequence was `/admin/evals` showing "no hard
-- failures" for a run that failed 17 of 53 cases, with no way to see which.
--
-- All nullable rather than defaulted: a run recorded before this migration
-- genuinely did not measure these, and 0 would read as "nothing passed, nothing
-- violated" rather than as "not measured" — the same reasoning as
-- `suggestion_gate_event.peakProximity` in 20260823100000.
ALTER TABLE "retrieval_eval_run" ADD COLUMN "minProximity" DOUBLE PRECISION;
ALTER TABLE "retrieval_eval_run" ADD COLUMN "passedCases" INTEGER;
ALTER TABLE "retrieval_eval_run" ADD COLUMN "forbiddenHits" INTEGER;
ALTER TABLE "retrieval_eval_run" ADD COLUMN "gateViolations" INTEGER;

-- The sweeps are stored as the evidence, not as a conclusion: the recommended
-- bar is re-derived from them on read, so a change to how a bar is chosen
-- applies to every stored run instead of only to the next one.
ALTER TABLE "retrieval_eval_run" ADD COLUMN "thresholdSweep" JSONB;
ALTER TABLE "retrieval_eval_run" ADD COLUMN "gateSweep" JSONB;

-- Which forbidden slug came back. A near-neighbour confusion is not a threshold
-- problem and no number fixes it, so the slug is the whole content of the
-- finding.
ALTER TABLE "retrieval_case_result" ADD COLUMN "forbiddenHit" TEXT;

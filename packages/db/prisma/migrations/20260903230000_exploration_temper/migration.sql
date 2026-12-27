-- How much of the fitted posterior's spread the serving draw explores.
--
-- A new migration rather than an edit to 20260903120000_decision_layer, whose
-- checksum has already been applied to a preview branch. Fix forward.
--
-- Set from the policy simulator, not chosen: on a scripted world the fitted
-- parameters were worth about three standard errors of welfare over staying
-- quiet, and serving them at full posterior spread gave back all of it — the
-- served policy came out indistinguishable from offering on every eligible
-- turn, while the same parameters taken greedily beat every baseline. The cause
-- is the interaction with the daily budget: at two offers a day, a slot spent
-- exploring is a slot the best moment later that day cannot use, so the cost of
-- exploring is the value of the forgone offer rather than of the mediocre one
-- taken.
ALTER TABLE "policy_config"
    ADD COLUMN "explorationTemper" DOUBLE PRECISION NOT NULL DEFAULT 0.25;

-- A scale, so the bounds are real. Zero is meaningful and allowed: the
-- propensity clip sits downstream of the draw and is what keeps every arm
-- observable, so a temper of zero still explores at the floor. Above one would
-- widen the posterior past what the data supports.
ALTER TABLE "policy_config" ADD CONSTRAINT "policy_config_exploration_temper_range"
    CHECK ("explorationTemper" >= 0 AND "explorationTemper" <= 1);

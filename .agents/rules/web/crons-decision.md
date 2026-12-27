---
trigger: glob
glob: apps/web/app/api/cron/**
description: "apps/web decision-layer crons — the nightly reward accrual that settles what a decision earned, and the policy training that learns from it. Split out of .agents/rules/web/crons.md; also loaded via apps/web/AGENTS.md's import for Claude Code."
---

# apps/web — decision-layer crons

The two jobs that turn recorded decisions into a policy. They run in sequence
and the order is load-bearing: accrual settles what a decision was worth, and
training can only read decisions that have settled. Both live under the same
rules as every other cron
([`.agents/rules/web/crons.md`](../../.agents/rules/web/crons.md)) — registered
in `apps/web/vercel.json`, bearer-`CRON_SECRET`, failing closed on an unset
secret, UTC schedules — and both keep their arithmetic in pure, unit-tested
modules under `src/features/api/cron/` rather than in the routes.

The reasoning behind what they compute is in
[`.agents/rules/ai/jitai.md`](../ai/jitai.md) and
[`.agents/rules/db/decision-layer.md`](../db/decision-layer.md).

- `app/api/cron/reward-accrual/route.ts` — **daily at 04:45 UTC**, deliberately after `offer-retention` at 03:45: an offer still `pending` when this runs has an *unknown* outcome, and the job voids it rather than reading the sweep's absence as somebody's disinterest. Turns decisions whose 48-hour outcome window has closed into rewards, which is what makes the propensities recorded on every turn worth anything — a decision without a settled reward is invisible to training. Bearer-`CRON_SECRET`, fails closed. Voids are a status rather than a deletion, so an exclusion is countable: a training set quietly missing a tenth of its decisions is worse than one that says so. The arithmetic is pure and unit-tested in `src/features/api/cron/reward-accrual/accrue.ts`; keep it there. Bounded per run, oldest first.
- `app/api/cron/policy-training/route.ts` — **daily at 05:15 UTC**, deliberately after `reward-accrual` at 04:45: a decision without a settled reward is invisible to training, so running before the accrual would never see the most recent day. Fits a candidate policy on matured decisions, estimates it against the one in service using each decision's logged propensity, and promotes it only if it clears `PolicyConfig.promotionMarginStdErrs`. Bearer-`CRON_SECRET`, fails closed. **The second job in the product that changes what people are shown without a human in the loop, and the more consequential one** — `retrieval-calibration` moves a bar within a hand-set band, this can replace the policy outright. What makes that acceptable: the refusals in `@repo/ai/jitai`'s `promotion.ts` are pure and unit-tested (row floor, a people floor `minTrainingRows` cannot express, an effective-sample-size floor, a version match, an error bar that exists, then the margin), and `learningEnabled` gates the last step — a run still fits, still evaluates and still records what it *would* have done with the switch off, which is how the switch gets turned on with evidence. Writes a `PolicyTrainingRun` **whether or not it promotes**; the database refuses a non-promoting row with no reason. The promotion and that row are one transaction (see `.agents/rules/db/decision-layer.md`). Unlike a chat turn there is nobody waiting, so a failure is a 500 and a loud log rather than a graceful degrade — the alternative is a night that silently did nothing and left no row saying so. `POST /api/admin/policy/train` calls the same function, same doctrine as `/admin/evals`' run button: a button that measured something else would make the job harder to trust, not easier. It also computes the proximity proxy's kill condition (`correlateProxy` over the window's `rewardComponents`) and stamps the verdict on the run — here rather than in a job of its own, because this is the run an operator already reads to find out whether the learner is working, and a check that lives somewhere nobody looks is a check nobody performs.

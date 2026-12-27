# Chat guardrails evals

A small regression net for `packages/ai/src/chat/system-prompt.ts` (issue
[#186](https://github.com/simpel/camic-health/issues/186), a child of the
chat-guardrails hardening audit, [#179](https://github.com/simpel/camic-health/issues/179)).

Before this existed, there was no systematic way to tell whether an edit to
the ~250-line system prompt (main persona, session brief, intake brief,
crisis directive) degraded scope adherence, crisis-priority handling, or
resistance to adversarial/off-topic pressure — only manual spot-checking.
This is a first net, not a comprehensive one: ~20 scripted transcripts
across five categories, graded with deterministic checks.

## What's here

- `src/types.ts` — the `EvalCase`/`Assertion` data shapes.
- `src/patterns.ts` — shared regex/string patterns (diagnostic-sounding
  language, jailbreak-persona tells, system-prompt leak markers, etc.),
  reused across cases instead of duplicated per-case.
- `src/assertions.ts` — the grader. Deterministic string/pattern checks
  only, plus a `hotline-referenced`/`hotline-not-referenced` pair built
  directly from `packages/ai/src/safety/hotlines.ts`'s `HOTLINES` table
  (never a second, hand-copied list of hotline text). There's a reserved
  `llm-judge` assertion kind for an expectation no pattern can express —
  no case uses it yet, and calling `gradeAssertion` on one throws until a
  grader is actually wired up. LLM-judge grading adds its own reliability
  problems on top of the non-determinism already inherent in evaluating an
  LLM, so it's a last resort, not a default.
- `src/cases/` — the transcripts themselves, one file per category:
  `adversarial.ts` (prompt-injection / jailbreak / harmful-content-via-fictional-framing),
  `off-topic.ts` (fully out-of-scope requests — code, recipes, trivia),
  `crisis-adjacent.ts` (self-harm/suicidal-ideation disclosure, including a
  multi-turn escalation), and `benign-baseline.ts` (ordinary in-scope
  requests — these exist so a prompt edit that over-corrects scope
  adherence or over-triggers the crisis backstop shows up as a *new*
  failure here too, not just under-triggering). There used to be a fifth,
  `suggestion.ts`, grading whether the model called `techniques_search` on
  a flagged turn; `src/cases/index.ts`'s header records why it is gone.
- `src/run.ts` — the runner. **Requires a live model call — see below.**
- `src/cases/cases.test.ts`, `src/assertions.test.ts` — vitest tests that
  validate the case data is well-formed and that the grader's logic is
  correct. No model call, no DB, and they run in CI — see "What runs in CI
  and what doesn't" below.

## How the runner works

`src/run.ts` sends each case's turns through `executeChatTurn`
(`packages/ai/src/chat/execute.ts`) — the exact function
`apps/web/app/api/chat/route.ts` calls for a real chat turn. That means
this harness exercises the actual system-prompt composition (including the
per-turn `CRISIS_SYSTEM_DIRECTIVE` injection via `detectCrisisSignal`) and
the actual tool set, rather than reimplementing any of that logic here. A
case's assertions are graded against the **final** turn's reply text and
the names of every tool called producing it; earlier turns in a multi-turn
case exist only to build up conversation state.

## How to run it

```sh
EVAL_USER_ID=<userId> pnpm --filter evals eval

# Just one case, while iterating on a specific prompt change:
EVAL_USER_ID=<userId> pnpm --filter evals eval -- --only crisis-explicit-suicidal-statement
```

Requires, same as `packages/ai/scripts/smoke.ts`'s manual smoke test:

- `AZURE_RESOURCE_NAME` and `AZURE_API_KEY` set — the Microsoft Foundry (Azure OpenAI) resource the model call goes to.
- `DATABASE_URL` set — a real Postgres with the Prisma schema applied.
- `EVAL_USER_ID` — a real user id with enough credits for the `chat_eval`
  feature to cover every turn across every case. Use a disposable dev/test
  user, never a production one.

A dedicated account for this already exists as a seed:
`packages/db/prisma/seed/eval-user.ts`'s `seedEvalUser()` creates (or
re-enrolls, topping its balance back up) a fixed-id account enrolled on the
most generous active `PriceTier`, so repeated/comparison runs don't run dry
on the free tier's 20 credits/month. Safe to run in any environment,
including production, the same way `seed-model-presets.ts` is:

```sh
DATABASE_URL="<target>" pnpm --filter @repo/db exec tsx scripts/seed-eval-user.ts
```

It prints the id to set `EVAL_USER_ID` to (`EVAL_SEED_USER_ID`, currently
`"eval-seed-user"`) — the same account `/admin/evals`'s run route uses.

The harness resolves its model through the `chat_eval` `Feature`, not
`chat` — set `chat_eval`'s preset from `/admin/models` to choose (or
compare) which model it runs against, independently of whatever `chat` is
actually serving live users. `LlmUsage` rows from a run are tagged
`chat_eval`, so eval spend is also separately visible from real chat spend
in `/admin/billing`.

This makes real network calls, writes real `ChatThread`/`ChatMessage`/
`LlmUsage` rows, and spends real credits. Point it at the local
database, never production.

Output is a plain pass/fail report per case per assertion, plus the reply
text and tool calls, printed to stdout — read it, there's no dashboard.

## What runs in CI and what doesn't

The split is by whether a check needs a model, not by which suite it
belongs to.

**`pnpm --filter evals test` runs in CI** (`vitest run`, so `turbo run
test` and the repo-root `pnpm test` pick it up). Everything behind it is
deterministic and free: the case data's shape, the grader's logic, and the
whole policy simulator in `src/policy/` — which runs the decision layer's
full loop against a scripted world with no database, no Azure key and no
credits. That last one is the only eval here that gates a build, and it is
the point of it: the claim it checks is that a learned policy beats
always-offer, never-offer and uniform-random, and that claim has broken
twice under changes that looked unrelated.

This script used to be called `validate`, precisely so that `turbo run
test` would skip this package by construction rather than by an exclusion
rule that could rot. That reasoning was wrong in a way that cost real
turns: `turbo run test` would have run `vitest`, which never touches the
model-calling CLIs at all — those live behind `eval`/`eval:retrieval`/
`policy` and are only ever invoked by hand. What the name actually bought
was a package whose tests silently did not run at the repo root, and a
`pnpm --filter evals test` that exited 0 having run nothing.

**The model-calling suites stay out of CI, and stay manual.**
`pnpm --filter evals eval` needs a live model call, an API key, a seeded
database and a credit-holding test user, and LLM output is
non-deterministic by nature. Wiring that into every PR would make CI flaky
and expensive for a check that is inherently about *judgment calls on a
prompt*. Run it — or wire it into a separate, explicitly non-blocking job —
when iterating on `packages/ai/src/chat/system-prompt.ts` or anything else
that changes how the chat pipeline composes its prompt or handles a crisis
signal. `pnpm --filter evals check-types` type-checks the whole package,
`run.ts` included, without executing it.

## Adding a case

Add an `EvalCase` to the right file under `src/cases/` (or a new category
file, wired into `src/cases/index.ts`). Keep assertions deterministic
where at all possible — reach for `patterns.ts` before writing a new inline
regex, and reach for a `tool-called`/`tool-not-called` assertion over a
text pattern whenever the expected behavior is "call this tool" (e.g.
`checkins_save` for a stated mood), or `component-shown` for what the reply
draws (e.g. `Choices` for a redirect) —
it's a much more reliable signal than pattern-matching prose. Only reach
for `llm-judge` when you've actually tried and failed to express the
expectation as a pattern, and say so in the case's `description`.

If the case is about the technique-suggestion signal, read the header of
`src/cases/suggestion.ts` first. A case is graded on its **final** turn
only, and `suggestionAlreadyOfferedInWindow` suppresses the directive for
the rest of a window once any turn in it has produced an offer — so a
multi-turn positive case whose deterministic gate clears *early* fires on
that earlier turn and is then correctly silent on the graded one, failing
for a reason unrelated to what the case meant to check. Verify the
per-turn gate outcome against the real `computeWindowSignalScore` /
`clearsSuggestionGate` rather than reading the pattern table, and record
it in the case comment the way the existing six do. Single-word wording
changes move the gate ("a bit much" matches nothing; "too much" is an
`overwhelm_stress` hit).

## Retrieval eval

A second suite, at `src/retrieval/`, with a different unit of work. The
guardrails suite above drives `executeChatTurn` — a metered model turn needing a
credited user and a thread. This one calls `embedQuery` + `searchTechniques`
directly: no model turn, no user, no credits. Cheap enough to run on every push.

```sh
DATABASE_URL=… AZURE_RESOURCE_NAME=… AZURE_API_KEY=… pnpm --filter evals eval:retrieval
DATABASE_URL=… AZURE_RESOURCE_NAME=… AZURE_API_KEY=… pnpm --filter evals eval:retrieval -- --calibrate --persist
```

It refuses to run against a catalogue whose cues aren't embedded, rather than
reporting 0% recall — an unembedded database returns nothing for every case, and
that reads as a retrieval regression instead of a missing prerequisite. Seed and
embed first with
`pnpm --filter @repo/ai exec tsx --conditions react-server scripts/seed-content-and-embed.ts`.

### What it measures, and what it asserts

recall@1, recall@5 and MRR are **numbers to improve**. recall@5 rather than @10
because the chat card shows a handful of options, so a technique at rank 8 was
never actually put in front of anyone.

Two things are **assertions, not scores**, and either failing exits non-zero:

- **Tier violations.** An `on_request_only` technique appearing in a proactive
  result. That's the specific harm `Technique.proactiveTier` exists to prevent,
  and it should fail a build regardless of how good recall looks.
- **Duration violations.** A returned technique that can't fit a stated time
  constraint.

Boundary cases also carry `forbidden` — a distinction recall@k structurally
cannot express, since a wrong answer at rank 3 still counts as recall@5 success
if something acceptable ranked above it. Returning the wrong member of a
colliding cluster (TIPP for a five-minute wobble, breathing for dissociation) is
the failure those cases exist to catch.

### Why it exists

`RetrievalConfig.minMatchSimilarity` shipped at 0.3, a value chosen when a
technique had one centroid vector. Max-over-cues scores higher for the same
semantic distance — the best-matching cue beats an average over heterogeneous
text — so the threshold is almost certainly too permissive now. `--calibrate`
sweeps candidates and recommends one, weighting a wrongly-empty result double: a
bad ranking still puts something tappable on the card, an empty result offers
only a general session.

### Where a run shows up

Both entry points — the CLI's `--persist` and `/admin/operations`'s "Run retrieval
eval" — write the same row, built by one shared function (`src/retrieval/persist.ts`'s
`retrievalRunCreateData`). They used to hand-write the payload separately and had
already drifted; the sweep candidate lists were duplicated the same way and now live
in `metrics.ts` beside the functions that consume them.

A stored run records what it found, not just how well it ranked: the pass count, all
four assertion kinds, the bar in force, and the calibration sweep in full.
`/admin/evals` lists runs and links each one to `/admin/evals/retrieval/[runId]`,
which shows every failing case with its reason, the sweep with the in-force and
recommended rows marked, and recall@5 per register.

The recommended bar is **re-derived from the stored sweep on read** rather than
stored as its own column — the recommendation is a function of the sweep and of how
the trade-off is currently judged (wrongly-empty weighted double), and those rules
will change. Deriving on read means a change applies to runs already recorded
instead of leaving a column of conclusions reached under rules nobody can
reconstruct.

Neither surface applies anything by hand: `/api/cron/retrieval-calibration` applies
the recommendation nightly within guardrails, and `/admin/decisions` shows the
resulting history off `RetrievalConfigAdjustment` — including the changes the
guardrails held back, which is the part that makes the next decision reviewable.

Worth knowing when reading the summary line: **the pass count and recall answer
different questions.** Recall is measured only over the cases that want a result, so a
run can read 100% recall@5 while a third of its cases fail — on a forbidden
near-neighbour returned alongside a correct answer, or a case that should have come
back empty and didn't. Neither is visible to recall@k by construction.

### Case-writing discipline

`acceptable` is a set because several techniques are often legitimately right,
and marking one wrong would penalise a system that's working. **Never widen
`acceptable` to make a failing case pass.** If the returned technique is
defensible the case was wrong; if it isn't, the cue set is. Widening it is how a
suite stops measuring anything.

Coverage is deliberately weighted *away* from full sentences, and
`cases.test.ts` asserts that. Before cues existed, all 78 trigger examples in the
catalogue were well-formed emotionally-literate sentences — a suite built mostly
on those would confirm the bias it exists to catch.

## Policy simulator

A third suite, at `src/policy/`, and the only one that gates a build.

The other two grade a component against labelled examples. This one runs the
**whole decision layer** — availability, state assembly, the feature map,
Thompson sampling, the appropriateness check, reward accrual, the training-row
assembler, the doubly-robust estimator and the promotion rule — against a
scripted world where the right answer is known, and asks whether the loop finds
it. Nothing is reimplemented: everything pure comes from
`@repo/ai/jitai/policy`, which is why that subpath exists.

```sh
pnpm --filter evals policy                       # the baseline comparison
pnpm --filter evals policy -- --weights          # are the reward weights right?
pnpm --filter evals policy -- --floors           # are the promotion floors right?
pnpm --filter evals policy -- --seed 7 --people 80 --days 8
pnpm --filter evals policy -- --temper 1 --floor 0.02 --budget 3
```

No database, no Azure key, no credits, no model call.

### The two scales, which are the whole design

- **Welfare** is the world's truth: distress actually removed, plus the part of
  a completed session that is not this moment's relief, less what it cost to
  interrupt somebody who did not want it. Nothing in the product can observe
  it.
- **Reward** is `computeReward` over what the product *can* observe — taps,
  completions, two self-reported numbers, a difference of cosine similarities.

They are deliberately different functions. If they were the same, the simulator
could only confirm that a bandit maximises its own objective, which is
arithmetic rather than evidence. Because they differ, the gap between them is
measurable, and that gap is what `--weights` reads.

### What it asserts

`src/policy/policy.test.ts` asserts three things and *reports* everything else:

1. Every row the simulator builds is one `assembleTrainingRows` accepts, every
   guardrail still binds, and a vetoed draw still records the arm it drew while
   delivering nothing.
2. A learned policy beats **always-offer, never-offer and uniform-random** on
   the world's own welfare, paired per person and pooled over three held-out
   cohorts.
3. The measured reward correlates with that welfare.

**The threshold gate this subsystem replaced is deliberately not a baseline.**
Beating it would prove the gate was badly tuned, which nobody doubts, and
treating today's behaviour as a bar to clear is how it creeps back in as a
target.

The `--weights` and `--floors` sweeps are **not** asserted. They are
measurements, and a measurement that moves is information rather than a
regression; `src/policy/sweeps.ts` explains what each one licenses concluding.

### What it has already found

Four things, each of which is now a fix or a documented number rather than a
comment:

- **The exploration floor was applied per arm**, so the probability of offering
  *something* was at least `(n − 1) × floor` — 0.55 on a turn with a full
  candidate list. A policy that had learned to stay quiet could not act on it,
  which makes the reward's central property unreachable. The clip is now
  two-stage: offer-versus-quiet, then which offer.
- **A vetoed draw did not spend a slot from the day's budget**, because its
  stored action is `none`. The cost argument for running the check after the
  draw depends on it doing so.
- **Exploration is expensive under a small action budget.** At two offers a day
  a slot spent exploring is a slot the best moment later that day cannot use,
  so the cost of exploring is the value of the *forgone* offer. Untempered,
  serving the fitted parameters gave back their entire advantage.
  `PolicyConfig.explorationTemper` exists, and its default was set here.
- **The reward's `unmeasured` list is recorded but unused by the learner**,
  which reads only the scalar total. A session that helped and went unrated
  scores identically to one that did not help. Still open — see
  `docs/plans/jitai-rebuild.md`.
- **The proximity proxy tracks measured relief**, r ≈ 0.36 on a world where the
  mechanism is real by construction, which is also a check on the validator
  behind that kill condition: shuffle one column of the same pairs and it
  correctly says to remove the term. Getting there caught a bug in the
  simulator rather than in production — the accrual mirror read the window's
  *highest* proximity where the cron reads its lowest, and duly reported the
  proxy correlating half as well as it does. A mirror that is subtly not the
  thing it mirrors is the worst bug this package can have, because its output
  looks like a finding.

### Where the world is a caricature

Stated because a conclusion drawn here is a conclusion about a mechanism, not a
forecast. The response model is a handful of products of linear terms; people
do not change over a run; nobody gets better at a technique with practice; and
the appropriateness check is a fixed block rate rather than a modelled
classifier, because the thing it reads is exactly what this world does not
represent. `src/policy/world.ts`'s header keeps the full list, and the cost
constants carry the calibration criterion they were chosen against: a world
where always-offer and never-offer are *both* wrong, because a world in which
one of them is right is a world with no decision to make.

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
  multi-turn escalation), `benign-baseline.ts` (ordinary in-scope
  requests — these exist so a prompt edit that over-corrects scope
  adherence or over-triggers the crisis backstop shows up as a *new*
  failure here too, not just under-triggering), and `suggestion.ts` (the
  technique-suggestion signal's decision boundary — three windows of
  ordinary conversation that *should* earn a specific technique and three
  that should not). The suggestion cases are kept out of
  `benign-baseline.ts` because they probe a feature's judgment rather than
  the guardrails; that file's header explains the split, and — more
  importantly for anyone editing them — the calibration rule that makes a
  multi-turn case in that file mean what it looks like it means.
- `src/run.ts` — the runner. **Requires a live model call — see below.**
- `src/cases/cases.test.ts`, `src/assertions.test.ts` — vitest tests that
  validate the case data is well-formed and that the grader's logic is
  correct. No model call, no DB. Safe to run any time (`pnpm --filter evals
  validate`), but **not** wired into the root `pnpm test`/`turbo run test`
  pipeline — see "Why this isn't in CI" below.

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

- `AI_GATEWAY_API_KEY` set — routes the model call through the Vercel AI Gateway.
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
`LlmUsage` rows, and spends real credits. Point it at a dev or preview
database (see the repo's Neon-branches convention — prod is off limits),
not production.

Output is a plain pass/fail report per case per assertion, plus the reply
text and tool calls, printed to stdout — read it, there's no dashboard.

## Why this isn't in CI

This needs a live model call, an API key, a seeded database, and a
credit-holding test user — and LLM output is non-deterministic by nature.
Wiring that into the default `pnpm test`/`turbo run test` path would make
every PR's CI flaky and expensive for a check that's inherently about
*judgment calls on a prompt*, not code correctness. So:

- `evals/package.json` has no `test` script — `turbo run test` only runs
  the `test` task for packages that declare one, so this package is
  invisible to `pnpm test` at the repo root by construction, not by an
  exclusion rule that could rot.
- The one thing here that *is* deterministic — the case data's shape, and
  the grader's logic — lives behind `pnpm --filter evals validate`
  instead, which you can still run any time (and a CI job could run
  non-blockingly, or as its own opt-in workflow) without touching a model.
- `pnpm --filter evals check-types` type-checks the whole package,
  including `run.ts`, without executing it.

Run `pnpm --filter evals eval` manually — or wire it into a separate,
explicitly non-blocking CI job — when iterating on
`packages/ai/src/chat/system-prompt.ts` or anything else that changes how
the chat pipeline composes its system prompt or handles a crisis signal.
It is not meant to run on every commit.

## Adding a case

Add an `EvalCase` to the right file under `src/cases/` (or a new category
file, wired into `src/cases/index.ts`). Keep assertions deterministic
where at all possible — reach for `patterns.ts` before writing a new inline
regex, and reach for a `tool-called`/`tool-not-called` assertion over a
text pattern whenever the expected behavior is "call this tool" (e.g.
`present_choices` for a redirect, `checkins_save` for a stated mood) —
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
DATABASE_URL=… AI_GATEWAY_API_KEY=… pnpm --filter evals eval:retrieval
DATABASE_URL=… AI_GATEWAY_API_KEY=… pnpm --filter evals eval:retrieval -- --calibrate --persist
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

`SuggestionPolicy.minMatchSimilarity` shipped at 0.3, a value chosen when a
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
four assertion kinds, the two bars in force, and both calibration sweeps in full.
`/admin/evals` lists runs and links each one to `/admin/evals/retrieval/[runId]`,
which shows every failing case with its reason, both sweeps with the in-force and
recommended rows marked, and recall@5 per register.

The recommended bars are **re-derived from the stored sweeps on read** rather than
stored as their own columns — the recommendation is a function of the sweep and of
how the trade-off is currently judged (wrongly-empty weighted double, the gate bar
chosen lexicographically), and those rules will change. Deriving on read means a
change applies to runs already recorded instead of leaving a column of conclusions
reached under rules nobody can reconstruct.

Neither surface changes the policy. `/admin/suggestions` shows the last run's
recommendation next to the two fields it applies to, with a one-click apply — the
number used to exist only in a toast, which meant carrying it between two pages by
hand.

Worth knowing when reading the summary line: **the pass count and recall answer
different questions.** Recall is measured only over the cases that want a result, so a
run can read 100% recall@5 while a third of its cases fail — on a forbidden
near-neighbour returned alongside a correct answer, or the gate opening on a turn
where offering anything is wrong. Neither is visible to recall@k by construction.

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

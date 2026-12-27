# @repo/ai

## Purpose

All server-side LLM usage for the paid tier, on the Vercel AI SDK (v7)
against Microsoft Foundry (Azure OpenAI) via `@ai-sdk/azure` (`src/azure.ts`;
deployment names in `src/azure-models.ts`, deployments in simpel/infra
`azure/variables.tf`): the metered `run-llm` wrappers, the
insights engine, the chat tool set + persona, and progress-report
generation.

## Key commands

- `pnpm --filter @repo/ai check-types` — type-check the package.
- `scripts/smoke.ts` (tsx, manual only) — end-to-end sanity of one metered
  call; needs `AZURE_RESOURCE_NAME`, `AZURE_API_KEY`, `DATABASE_URL`, and a paid test user.

## Conventions

- **Every model call in the repo goes through `src/run-llm.ts`**
  (`runGenerateText` / `runGenerateObject` / `runStreamText`). Never import
  `generateText`/`generateObject`/`streamText` from `ai` anywhere else.
  Each wrapper resolves `getModel(feature)` — async, see below — exactly
  once at the top, before `reserveCredits(profileId, feature,
  estimateMilliCreditsForResolution(feature, modelId, marginPercent))` (the
  enforcement short-circuit, as of Phase 5 — a caller whose balance is
  already at or below zero never reaches the provider; a positive balance
  that's merely short of the estimate is let through instead of refused, so
  the call that empties the account still runs — see
  `packages/billing/AGENTS.md`'s credit-accounting doc for why), then the
  model call with `MAX_OUTPUT_TOKENS[feature]`, then an `LlmUsage` row
  carrying the call's modeled cost *and* the resolved `modelPresetId`/
  `marginPercentAtCall` audit snapshot, then `settleHold` against the
  reservation (or `releaseHold` on a failure path that spent nothing — see
  packages/billing/AGENTS.md and docs/plans/credit-metering-hardening.md).
  The same resolved `{presetId, modelId, marginPercent}` triple is threaded
  through to every one of those steps rather than re-resolved — an admin
  editing a preset mid-call must never make one call's reserve and settle
  disagree (issue #157/#162). Usage-recording and settle/release failures
  never fail the user-facing call; an unsettled hold is picked up later by
  `apps/web/app/api/cron/credit-hold-sweep`. There's no Stripe usage meter to
  report to anymore — the `LlmUsage` row is the only record of what a call
  cost, read by the admin cost/margin views.
  - **Deliberate exception: `src/admin-image-generate.ts`** (`generateHeroImage`)
    calls the AI SDK's `generateImage` directly, bypassing `run-llm.ts`. It
    generates /learn article and technique detail-page hero images for
    admins — there is no `Profile`
    to charge (it's not a user-facing paid feature) and no meaningful token
    budget to reserve against (image generation is priced per-image, not
    per-token, and `MAX_OUTPUT_TOKENS`/the resolved-preset credit estimate
    are both token-shaped). If image generation grows a second caller, or
    needs cost tracking, revisit rather than copying the bypass.
  - **`timeoutMs` also turns provider retries off** (`maxRetries: 0`, via
    `deadlineOptions`) — deliberately one option rather than two. The AI SDK
    waits its retry backoff, 2s initially, on the *same* abort signal it was
    handed, so on the 4s budget the two chat classifiers run under, a
    retryable 429/503 spent half the deadline asleep and then threw
    `DOMException: Delay was aborted` — losing the status code that caused it,
    for a retry that could never have landed in time. A deadline that short
    *is* the retry policy. Don't reintroduce retries under one without
    raising the budget past the backoff first.
  - A caller that **fails open** on a model call — the chat classifiers, whose
    timeout means only that a turn goes unflagged — logs through
    `logFailOpenLlmError`, not `console.error(msg, err)` directly. A hit
    deadline is a routine outcome and gets one line; passing the `DOMException`
    an abort throws to `console.error` prints the class's entire numeric
    constant table, which is how a working fail-open path came to fill the
    production log like an incident.
- Privacy rules for prompts: only redacted free text and coarse
  (day-granularity) dates go to the model — never user ids, names, or
  emails. Use `src/redact.ts` (`redactPii`, `buildCorpusEntry`) when
  building corpora. Never log prompt or response bodies anywhere;
  `LlmUsage` stores token counts only.
- Insights (`src/insights/`) are cached in the `Insight` table keyed by
  `(userId, kind, windowDays)` with a source-data fingerprint + 7-day TTL;
  `getInsight` serves stale (flagged) results instead of recomputing when
  the user can't spend tokens. LLM calls are skipped entirely below
  minimum-data thresholds — empty payloads are a first-class state the UI
  renders as "not enough data yet".
- Insight payloads, report content, and chat outputs are validated with the
  zod schemas in `src/insights/types.ts` / `src/reports/generate.ts`; keep
  schemas lenient (defaults, `.catch`) so malformed LLM output degrades
  instead of throwing.
- Anything user-visible must stay non-clinical: reflection language, no
  diagnosis, early-warning copy phrased as "consider reaching out for
  support".

## Chat tools & prompt

Split across four files under `.agents/rules/ai/` — the reply-shape and tool-design contract, session-thread confinement, the decision layer, and the decision layer's learning half — each independently under Antigravity's ~12,000-character nested-file limit (root `AGENTS.md`'s "Monorepo structure" section explains why). Claude Code pulls all four in below; Antigravity loads them on its own, glob-scoped to `packages/ai/src/chat/**` and `packages/ai/src/jitai/**`.

@../../.agents/rules/ai/chat-tools.md
@../../.agents/rules/ai/session-context.md
@../../.agents/rules/ai/jitai.md
@../../.agents/rules/ai/jitai-learning.md

## Subpath exports

Split into `.agents/rules/ai/subpath-exports.md` — this file was just over Antigravity's ~12,000-character nested-file limit with this section inline (root `AGENTS.md`'s "Monorepo structure" section explains why). Claude Code pulls it in below; Antigravity loads it independently, glob-scoped to `packages/ai/src/**`.

@../../.agents/rules/ai/subpath-exports.md

## Model resolution, pricing & safety

Split into `.agents/rules/ai/model-resolution.md` to keep this file under Antigravity's ~12,000-character nested-file limit (root `AGENTS.md`'s "Monorepo structure" section explains why). Claude Code pulls it in below; Antigravity loads it independently, glob-scoped to `packages/ai/src/**`.

@../../.agents/rules/ai/model-resolution.md

## Technique retrieval

Split into `.agents/rules/ai/technique-retrieval.md` for the same reason. Claude Code pulls it in below; Antigravity loads it independently, glob-scoped to `packages/ai/**`. Its read-side counterpart is `.agents/rules/db/technique-retrieval.md`.

@../../.agents/rules/ai/technique-retrieval.md

# @repo/ai

## Purpose

All server-side LLM usage for the paid tier, on the Vercel AI SDK (v7)
routed through the Vercel AI Gateway: the metered `run-llm` wrappers, the
insights engine, the chat tool set + persona, and progress-report
generation.

## Key commands

- `pnpm --filter @repo/ai check-types` — type-check the package.
- `scripts/smoke.ts` (tsx, manual only) — end-to-end sanity of one metered
  call; needs `AI_GATEWAY_API_KEY`, `DATABASE_URL`, and a paid test user.

## Conventions

- **Every model call in the repo goes through `src/run-llm.ts`**
  (`runGenerateText` / `runGenerateObject` / `runStreamText`). Never import
  `generateText`/`generateObject`/`streamText` from `ai` anywhere else.
  Each wrapper resolves `getModel(feature)` — async, see below — exactly
  once at the top, before `reserveCredits(profileId, feature,
  estimateMilliCreditsForResolution(feature, modelId, marginPercent))` (the
  enforcement short-circuit, as of Phase 5 — a caller whose balance can't
  cover the feature's estimate never reaches the provider), then the model
  call with `MAX_OUTPUT_TOKENS[feature]`, then an `LlmUsage` row carrying
  the call's modeled cost *and* the resolved `modelPresetId`/
  `marginPercentAtCall` audit snapshot, then `settleHold` against the
  reservation (or `releaseHold` on a failure path that spent nothing — see
  packages/billing/CLAUDE.md and docs/plans/credit-metering-hardening.md).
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
- **Model selection is admin-editable data, not code or env vars** (issue
  #157, "admin-configurable model presets"). A `ModelPreset` pairs one
  `GatewayModel` catalog row (synced nightly from
  `gateway.getAvailableModels()` by `src/gateway-catalog-sync.ts` /
  `apps/web/app/api/cron/sync-model-catalog`, sibling to but separate from
  `reconcile-model-rates`) with a `marginPercent` (unbounded, including
  negative). Each `Feature` gets one `FeatureModelAssignment` row pointing
  at a preset; an unassigned feature falls back to whichever preset has
  `isDefault: true`. Admins manage all of this on `/admin/models`
  (`apps/web/app/admin/models`). `getModel(feature)` in `src/models.ts` is
  now `async`, resolving `{ presetId, modelId, marginPercent }` through
  `src/feature-preset-cache.ts` (1-minute in-process cache, mirroring
  `model-rate-cache.ts`'s pattern — see that file for the two deliberate
  differences: shorter TTL, and blocking on a cold cache since this gates
  which model gets called rather than running after the fact). **Nothing
  reads an `AI_MODEL_*` env var anymore** — `FEATURE_TIERS`/`TIER_MODELS`/
  the old tier system were deleted outright, not deprecated alongside the
  new system. `ALL_FEATURES` (also `src/models.ts`) is the canonical
  `Feature[]` enumeration, replacing the old `Object.keys(FEATURE_TIERS)`
  idiom. Plain `"provider/model"` strings still route through the AI
  Gateway automatically when `AI_GATEWAY_API_KEY` is set.
- `src/model-pricing.ts` (`MODEL_PRICES`) is the per-model rate table —
  input, cached input, output, in USD per 1M tokens. **Pointing a preset at
  a new catalog model means adding its rates here too**: an
  unpriced model still records exact token counts, but `costMicroUsd` comes
  out null (never zero) and `/admin/billing` flags the gap. Cost is computed
  once, at write time, and frozen on the `LlmUsage` row — every reader sums
  the stored number, so editing a rate never rewrites what history cost.
  Rates are hand-entered list prices and drift; re-check the provider page
  before making a margin call on them.
- **As of Phase 6, `MODEL_PRICES` is a cold-start seed, not the rate
  table.** `usageCost`'s actual resolution order is `ModelRate` (DB,
  calibrated daily by `apps/web/app/api/cron/reconcile-model-rates` against
  real AI Gateway spend — see `src/reconciliation.ts` for the full
  bounded/asymmetric/minimum-sample guardrails) → `MODEL_PRICES` →
  `FALLBACK_PRICE`. `src/model-rate-cache.ts` fronts the DB read with an
  in-process, short-TTL cache so `usageCost` — on the hot path of every
  metered call — never blocks on a query; see that file's doc comment for
  why it stays synchronous instead of becoming `async`. Reconciliation only
  ever changes **how much work one credit buys** for a model; it must never
  touch `CREDIT_COST_MICRO_USD`, the tier catalog, or `LlmUsage.costMicroUsd`
  — see the warning box in docs/plans/credit-metering-hardening.md.
- **Model *choice* is admin-editable; model *eligibility* for a
  clinically-adjacent feature isn't** (issue #188, part of #179's
  chat-guardrails audit). `src/model-safety.ts`'s `GATED_FEATURES` (currently
  just `chat`) and `SAFETY_REVIEWED_MODEL_IDS` are a hardcoded allowlist —
  not a DB table, since the issue only asked for enforcement, not an admin
  UI to curate the allowlist itself. `isSafetyReviewedModel(feature,
  gatewayModelId)` is the one check both write paths call before committing:
  `PUT /api/admin/models/assignments/[feature]` (assigning a feature to a
  preset) and `PATCH /api/admin/models/presets/[id]` (editing a preset's
  model, for a preset that currently backs a gated feature — presets are
  shared across features, so repointing one's model is just as much a
  routing decision as reassigning a feature). `/admin/models`'s
  feature-assignment picker also filters a gated feature's preset options to
  the allowlist client-side, but that's UI-only convenience layered on top —
  the two API routes are what actually enforce it. `model-safety.ts` has no
  `@repo/db` import, unlike `models.ts` itself, so it's safely
  value-importable from that client component via `@repo/ai/model-safety`
  without pulling Prisma into the browser bundle (same reasoning as
  `./insights/kinds`/`./admin-image` above). Extend `GATED_FEATURES`/
  `SAFETY_REVIEWED_MODEL_IDS` together if another feature starts doing
  open-ended reasoning over clinically-sensitive content; every extraction-
  tier feature today stays ungated on purpose.
- `getProviderOptions(modelId)` carries per-provider request options for an
  *already-resolved* model id (not a `Feature` — `run-llm.ts` passes the
  same `modelId` it just got back from `getModel`, rather than triggering a
  second cache read), keyed by provider name (`{ openai: {...} }`) so a
  cross-provider override ignores them instead of erroring. Chat's GPT-5
  entries (`reasoningEffort`/`textVerbosity` low) are the model-level half of
  the short-reply contract — keep prompt rules and these in sync.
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
- Subpath exports: `./insights`, `./insights/kinds`, `./chat`, `./reports`,
  `./admin-image`, `./admin-image-generate`. `./insights/kinds` exists
  because the barrel pulls in Prisma via `getInsight` — **client components
  must import shared constants from `@repo/ai/insights/kinds` (or use
  `import type` from the barrel), never value-import the barrels**, or the
  production build breaks bundling `pg` into the browser. `./admin-image`
  (`src/admin-image.ts`) is the same fix for the same reason: it has no
  Prisma dependency, unlike the barrel it would otherwise be re-exported
  through (via `run-llm.ts`). `generateHeroImage` itself needs Prisma (it
  writes an `LlmUsage` row) so it lives in the separate
  `src/admin-image-generate.ts` / `./admin-image-generate` instead —
  keeping it in `admin-image.ts` once broke the `/admin/images` client
  bundle, since `MODEL_CATALOG`/`estimateCostUsd` are imported client-side
  there and would have dragged Prisma along with them. The admin
  hero-images generator imports `MODEL_CATALOG`/`MODEL_LABELS` and
  `estimateCostUsd` client-side to render its cost estimate — always from
  `@repo/ai/admin-image`, never `@repo/ai`. **Every file under `src/` that
  imports `@repo/db` (directly or via `@repo/db/queries`) must start with
  `import "server-only";`** — this package depends on the `server-only` npm
  package for exactly that. It doesn't prevent a client-safe module from
  gaining a Prisma import by mistake, but it turns that mistake into an
  explicit `server-only` build error at the offending file instead of a
  multi-hop Turbopack chunking failure surfaced three imports away (the
  original form of the `admin-image.ts` break above).
  `/admin/images` also reads `costForGatewayModel`, the reverse lookup
  `estimateCostUsd` doesn't provide: `ArticleImage`/`TechniqueImage.model`
  stores the Gateway id (`generateHeroImage`'s return, e.g.
  `"google/imagen-4.0-ultra-generate-001"`), not the shorter
  `ArticleImageModelId` catalog key, so totaling *historical* spend from
  already-generated rows has to go id → cost rather than key → cost.
- Insight payloads, report content, and chat outputs are validated with the
  zod schemas in `src/insights/types.ts` / `src/reports/generate.ts`; keep
  schemas lenient (defaults, `.catch`) so malformed LLM output degrades
  instead of throwing.
- Anything user-visible must stay non-clinical: reflection language, no
  diagnosis, early-warning copy phrased as "consider reaching out for
  support".
- The in-app chat is **short replies + buttons**, and `src/chat/` is where
  that is enforced: `system-prompt.ts` caps a turn at a few sentences and
  bans multi-section plans, and `present_choices` / `request_mood_rating` in
  `tools.ts` exist only so the model can hand the UI something to render as
  buttons (they fetch nothing, and have no MCP counterpart — see
  `apps/web/src/features/chat/chat-client.tsx` for how each is drawn). When adding
  chat behaviour, prefer a tool the UI can render over another paragraph of
  prompt telling the model to describe something. Reply-shape rules are
  app-specific and deliberately *not* mirrored into `@repo/mcp`'s
  instructions — an external MCP client has no buttons.
- `MAX_OUTPUT_TOKENS.chat` covers reasoning tokens as well as the answer on a
  reasoning model, which is why it's loose (and why chat sets
  `reasoningEffort`/`textVerbosity` low via `getProviderOptions`). A reply
  that stops mid-sentence means `finishReason: "length"`, not a bug in the
  stream — the chat route flags it on the message metadata and the client
  offers to continue.

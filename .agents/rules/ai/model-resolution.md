---
trigger: glob
glob: packages/ai/src/**
description: "@repo/ai model resolution, pricing, and safety gating — admin-editable presets, the ModelRate/MODEL_PRICES resolution order, the clinically-gated model allowlist, and per-provider request options. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
---

# @repo/ai — model resolution, pricing, and safety gating

Which model a `Feature` runs on, what its tokens cost, and whether it is
allowed to run that feature at all. Three separate questions with three
separate owners — `feature-preset-cache.ts`, `model-pricing.ts`/
`model-rate-cache.ts`, and `model-safety.ts` — and the third is the only one
an admin cannot change.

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
  `./insights/kinds`/`./admin-image` — see
  `.agents/rules/ai/subpath-exports.md`). Extend `GATED_FEATURES`/
  `SAFETY_REVIEWED_MODEL_IDS` together if another feature starts doing
  open-ended reasoning over clinically-sensitive content; every extraction-
  tier feature today stays ungated on purpose.
- `getProviderOptions(modelId)` carries per-provider request options for an
  *already-resolved* model id (not a `Feature` — `run-llm.ts` passes the
  same `modelId` it just got back from `getModel`, rather than triggering a
  second cache read), keyed by provider name (`{ openai: {...} }`) so a
  cross-provider override ignores them instead of erroring. GPT-6's
  `reasoningEffort`/`textVerbosity` low entries are the model-level half of
  the short-reply contract — keep prompt rules and these in sync. Its
  `gateway.only` keeps requests off Azure, whose content filter refuses
  messages disclosing suicidal thoughts — never remove it.

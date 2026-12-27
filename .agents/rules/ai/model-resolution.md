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
  deployed model (`ModelPreset.gatewayModelId`, an Azure deployment name from
  `src/azure-models.ts`'s `AZURE_MODELS` — the column and its `GatewayModel`
  FK target keep their pre-Azure names) with a `marginPercent` (unbounded,
  including negative). Each `Feature` gets one `FeatureModelAssignment` row
  pointing at a preset; an unassigned feature falls back to whichever preset
  has `isDefault: true`. Admins manage all of this on `/admin/models`
  (`apps/web/app/admin/models`), whose picker lists `AZURE_LANGUAGE_MODELS`;
  both preset write routes reject anything outside it. `getModel(feature)` in
  `src/models.ts` is `async`, resolving `{ presetId, modelId, marginPercent }`
  through `src/feature-preset-cache.ts` (1-minute in-process cache, blocking
  on a cold cache since this gates which model gets called). **Nothing reads
  an `AI_MODEL_*` env var anymore.** `ALL_FEATURES` (also `src/models.ts`) is
  the canonical `Feature[]` enumeration. Every call goes through the one
  provider instance in `src/azure.ts` (`createAzure`, v1 API, reading
  `AZURE_RESOURCE_NAME`/`AZURE_API_KEY` per request). **Adding a model means
  deploying it in simpel/infra first, then adding it to `AZURE_MODELS`.**
- `src/model-pricing.ts` (`MODEL_PRICES`) is the per-model rate table —
  input, cached input, output, in USD per 1M tokens, keyed by deployment
  name. **Pointing a preset at a new deployment means adding its rates here
  too**: an unpriced model still records exact token counts, but is charged
  at the pessimistic `FALLBACK_PRICE` and flagged (`costEstimated`). Cost is
  computed once, at write time, and frozen on the `LlmUsage` row — every
  reader sums the stored number, so editing a rate never rewrites what
  history cost. Rates are hand-entered list prices and drift; re-check the
  Azure pricing page before making a margin call on them. (The Phase 6
  `ModelRate` reconciliation cron was removed with the move to Azure, which
  has no spend report to calibrate against; the `ModelRate` tables are
  historical.)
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
  second cache read), keyed `azure` (what the Azure provider's Responses
  models read). GPT-6's `reasoningEffort`/`textVerbosity` low entries are the
  model-level half of the short-reply contract — keep prompt rules and these
  in sync.
- **Azure's content filter.** The previous setup deliberately kept chat off
  Azure because Azure's default content filter refused messages disclosing
  suicidal thoughts. The deployments now run on Azure, so the deployment's
  content-filter (RAI) policy in simpel/infra decides whether a crisis
  disclosure gets an answer or a refusal — check it with the guardrails eval
  (`/admin/evals`) before trusting chat with real users.

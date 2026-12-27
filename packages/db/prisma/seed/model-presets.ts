import { prisma } from "../../src/index";

/**
 * Canonical default `GatewayModel`/`ModelPreset`/`FeatureModelAssignment`
 * baseline (issue #157/#160) — the same rows the `20260811140000_model_presets`
 * migration hand-inserts on first deploy (see that migration for why the
 * bootstrap insert lives there too). Both presets point at the one
 * deployed language model today; they stay separate so an admin can give
 * extraction its own margin or, once a second deployment exists, model. This module exists so the baseline can be re-established
 * on demand, the same way `seedTechniques`/`seedArticles` can — see
 * `packages/db/AGENTS.md` and `scripts/seed-model-presets.ts`.
 *
 * **Deliberately create-if-missing, not upsert-and-overwrite** — the one
 * real difference from `seedTechniques`'s pattern. Techniques are pure CMS
 * copy: re-running that seed intentionally reverts any admin content edit
 * back to canonical code. A `ModelPreset`'s `marginPercent` and a
 * `FeatureModelAssignment`'s target preset are billing-relevant admin
 * config set from `/admin/models`, not content — silently resetting an
 * admin's configured margin back to the 100% default on every reseed would
 * be a real, surprising financial side effect, not a harmless copy revert.
 * So this only ever fills in a *missing* row; an existing one (including
 * one edited from the seeded defaults) is left untouched.
 */

// The Azure deployments (simpel/infra azure/variables.tf). Mirrors
// `@repo/ai`'s `AZURE_MODELS` (packages/ai/src/azure-models.ts) — restated
// rather than imported because @repo/ai depends on this package.
const SEED_GATEWAY_MODELS = [
  { id: "gpt-6-luna", name: "GPT-6 Luna", provider: "azure", modelType: "language" },
  { id: "text-embedding-3-small", name: "text-embedding-3-small", provider: "azure", modelType: "embedding" },
  { id: "gpt-image-2", name: "GPT Image 2", provider: "azure", modelType: "image" },
] as const;

const EXTRACTION_PRESET_ID = "model_preset_extraction_seed";
const CONVERSATION_PRESET_ID = "model_preset_conversation_seed";

const SEED_PRESETS = [
  { id: EXTRACTION_PRESET_ID, name: "Extraction", gatewayModelId: "gpt-6-luna", marginPercent: 100, isDefault: false },
  { id: CONVERSATION_PRESET_ID, name: "Conversation", gatewayModelId: "gpt-6-luna", marginPercent: 100, isDefault: true },
] as const;

// Translates today's (pre-preset-system) FEATURE_TIERS 1:1 — see the
// migration's own comment for the same mapping.
const SEED_ASSIGNMENTS: Record<string, string> = {
  chat: CONVERSATION_PRESET_ID,
  insight_themes: EXTRACTION_PRESET_ID,
  insight_effectiveness: EXTRACTION_PRESET_ID,
  insight_patterns: EXTRACTION_PRESET_ID,
  report: EXTRACTION_PRESET_ID,
  summary: EXTRACTION_PRESET_ID,
  session_invite: EXTRACTION_PRESET_ID,
  session_title: EXTRACTION_PRESET_ID,
  checkin_tags: EXTRACTION_PRESET_ID,
  opening_greeting: CONVERSATION_PRESET_ID,
  formulation: EXTRACTION_PRESET_ID,
  intake_extraction: EXTRACTION_PRESET_ID,
  topic_shift: EXTRACTION_PRESET_ID,
  // Safety-gated, so it needs a model on `SAFETY_REVIEWED_MODEL_IDS`.
  intervention_veto: CONVERSATION_PRESET_ID,
  // Structured extraction over a transcript, like every other entry here —
  // and worth stating because the *absence* of this line was not a crash but
  // a silent cost regression: an unassigned feature falls back to whichever
  // preset is `isDefault`, which is Conversation, so the session context
  // brief would have quietly run on the conversational model once per
  // session start.
  session_topic_brief: EXTRACTION_PRESET_ID,
  // Defaults to the same preset as `chat` — an admin can then repoint just
  // this one from /admin/models to run the eval harness against a
  // candidate model, without touching what real users are served.
  chat_eval: CONVERSATION_PRESET_ID,
};

export async function seedModelPresets(): Promise<void> {
  for (const model of SEED_GATEWAY_MODELS) {
    // Safe to always refresh name/provider on the catalog row itself —
    // unlike margin/assignment below, these aren't admin-editable.
    await prisma.gatewayModel.upsert({
      where: { id: model.id },
      create: { id: model.id, name: model.name, provider: model.provider, modelType: model.modelType },
      update: { name: model.name, provider: model.provider, modelType: model.modelType },
    });
  }

  let presetsCreated = 0;
  for (const preset of SEED_PRESETS) {
    const existing = await prisma.modelPreset.findUnique({ where: { id: preset.id } });
    if (existing) continue;
    await prisma.modelPreset.create({ data: preset });
    presetsCreated++;
  }

  let assignmentsCreated = 0;
  for (const [feature, presetId] of Object.entries(SEED_ASSIGNMENTS)) {
    const existing = await prisma.featureModelAssignment.findUnique({ where: { feature } });
    if (existing) continue;
    await prisma.featureModelAssignment.create({ data: { feature, presetId } });
    assignmentsCreated++;
  }

  console.log(
    `Model presets: ${SEED_GATEWAY_MODELS.length} model(s) upserted, ${presetsCreated} preset(s) and ${assignmentsCreated} assignment(s) created (any pre-existing rows left untouched).`,
  );
}

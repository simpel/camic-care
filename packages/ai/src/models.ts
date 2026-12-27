import type { JSONValue } from "ai";
import { chargeableMicroUsd, usageCost } from "./model-pricing";
import { milliCreditsForCostMicroUsd } from "@repo/billing";
import { ensureFeaturePresetCacheWarm, getCachedFeaturePreset } from "./feature-preset-cache";

/**
 * `chat_eval` is not a real product surface — it's what the chat-guardrails
 * eval harness (`evals/`) resolves its model through, via `executeChatTurn`'s
 * optional `feature` override (`packages/ai/src/chat/execute.ts`, defaults
 * to `"chat"` for every real call site). The point is to let an admin pick
 * which model the eval harness runs against, independently of whatever
 * `chat` is actually serving live users — from `/admin/models`, the same
 * admin-editable preset system every other `Feature` already goes through,
 * rather than a second, bespoke override mechanism. Deliberately **not**
 * added to `model-safety.ts`'s `GATED_FEATURES`: the harness exists partly
 * to evaluate a *candidate* model's crisis/adversarial handling before
 * deciding whether it earns a safety review for `chat` itself, so gating it
 * the same way would be circular. Excluded from `/privacy`'s model
 * disclosure (`apps/web/src/features/privacy/models-used.tsx`) since it
 * never touches a real user's data.
 */
export type Feature =
  | "chat"
  | "insight_themes"
  | "insight_effectiveness"
  | "insight_patterns"
  | "report"
  | "summary"
  | "session_invite"
  | "session_title"
  | "checkin_tags"
  | "opening_greeting"
  | "formulation"
  | "intake_extraction"
  | "topic_shift"
  | "intervention_veto"
  | "session_topic_brief"
  | "technique_cue_draft"
  | "chat_eval";

/** Canonical enumeration of every `Feature`, e.g. for `/privacy`'s
 * per-feature model disclosure (issue #166) or building `CREDIT_ESTIMATES`-
 * style maps. Replaces `Object.keys(FEATURE_TIERS)` now that model
 * assignment lives in the `FeatureModelAssignment` table, not a code map —
 * see the doc comment on `getModel` below. */
export const ALL_FEATURES: Feature[] = [
  "chat",
  "insight_themes",
  "insight_effectiveness",
  "insight_patterns",
  "report",
  "summary",
  "session_invite",
  "session_title",
  "checkin_tags",
  "opening_greeting",
  "formulation",
  "intake_extraction",
  "topic_shift",
  "intervention_veto",
  "session_topic_brief",
  "technique_cue_draft",
  "chat_eval",
];

/** Output-token ceiling per feature — unchanged by the preset system
 * (issue #161): this bounds a call's shape (how long a reply/extraction can
 * run), which is a property of the *feature*, not of whichever model or
 * margin an admin currently has it pointed at. */
export const MAX_OUTPUT_TOKENS: Record<Feature, number> = {
  chat: 4096,
  insight_themes: 4096,
  insight_effectiveness: 2048,
  insight_patterns: 4096,
  report: 4096,
  // Covers two callers at different scales: `generateThreadSummary`'s
  // few-sentence recap, and `generateThreadCompaction`'s rolling account of a
  // long thread, which is a few paragraphs and would truncate under the 512
  // this used to be. A ceiling, not a target — the shorter caller is
  // unaffected by the headroom.
  summary: 1024,
  session_invite: 512,
  session_title: 64,
  checkin_tags: 256,
  // A few sentences and three short replies, with room for a reasoning model.
  opening_greeting: 768,
  formulation: 512,
  intake_extraction: 512,
  topic_shift: 32,
  // A boolean verdict on one concrete action. Replaces the gate's
  // `technique_suggestion`, which asked an abstract window-level question —
  // "would a technique help here" — that the thing answering it could not
  // separate from "am I, an ordinary conversation, already helping". This one
  // names the technique and asks whether offering *that* right now would be
  // wrong, which is a far easier judgement and a checkable one.
  // Roomy for one boolean because the model reasons before answering.
  intervention_veto: 512,
  // Four short prose fields (see SessionContextBriefSchema in
  // chat/topic-brief.ts), not a classifier verdict — closer to `formulation`
  // than to `topic_shift`. Loose enough that a reasoning model's thinking
  // tokens don't eat the answer.
  session_topic_brief: 1024,
  // A dozen short cue strings per call, not a classifier verdict — closer to
  // `intake_extraction` than to `topic_shift`. Loose enough that a reasoning
  // model's thinking tokens don't eat the answer.
  technique_cue_draft: 2048,
  // Same ceiling as `chat` — this feature exists to evaluate chat's own
  // reply behavior (evals/, executeChatTurn's optional `feature` override),
  // so it needs to allow the same reply shape/length chat does, not the
  // small ceiling every other classifier/extraction feature gets.
  chat_eval: 4096,
};

/**
 * Resolves which model (and at what margin) serves a `Feature` — replaces
 * `FEATURE_TIERS`/`TIER_MODELS`/the `AI_MODEL_<FEATURE>`/`AI_MODEL_TIER_<TIER>`
 * env-var override chain entirely (issue #161, part of #157's
 * admin-configurable model presets). Routing is now admin-editable data
 * (`ModelPreset`/`FeatureModelAssignment`, DB-seeded from the old tier
 * defaults — see the `20260811140000_model_presets` migration), not a code
 * constant or an environment variable: nothing in this app reads an
 * `AI_MODEL_*` env var anymore.
 *
 * `async` because resolution reads `feature-preset-cache.ts`'s in-process
 * cache (short-TTL, DB-backed) rather than a frozen-at-module-load map —
 * but every feature call site already only ever calls into `run-llm.ts`'s
 * already-async wrappers and never called `getModel` directly, so this
 * signature change touches zero feature call sites. The two pre-existing
 * exceptions that *do* call `getModel` directly outside `run-llm.ts` —
 * `run-llm.ts` itself and `apps/web/src/features/privacy/models-used.tsx`'s
 * `ModelsUsed` — both need their own `await` (issue #166's amendment).
 *
 * Returns `modelId` (the gateway model id, e.g. `"openai/gpt-6-luna"`) and
 * `marginPercent` for `run-llm.ts` to price the call at, plus `presetId` so
 * `LlmUsage` can snapshot which preset actually served it for audit
 * traceability (issue #162).
 */
export async function getModel(
  feature: Feature,
): Promise<{ presetId: string; modelId: string; marginPercent: number }> {
  await ensureFeaturePresetCacheWarm();
  const resolved = getCachedFeaturePreset(feature);
  return { presetId: resolved.presetId, modelId: resolved.gatewayModelId, marginPercent: resolved.marginPercent };
}

/**
 * Per-provider request options for an already-resolved model id — kept
 * synchronous and taking `modelId` directly (rather than a `Feature`, which
 * would need to re-resolve it) so `run-llm.ts` can pass the same resolved
 * value it just awaited from `getModel` without a second cache read.
 */
export function getProviderOptions(modelId: string): Record<string, Record<string, JSONValue>> | undefined {
  if (modelId.startsWith("openai/gpt-6")) {
    return {
      openai: { reasoningEffort: "low", textVerbosity: "low" },
      // Never Azure: its content filter rejects messages disclosing suicidal
      // thoughts, so the person gets a refusal instead of an answer.
      gateway: { only: ["openai", "bedrock"] },
    };
  }
  return undefined;
}

/**
 * Pre-call credit estimate given an *already-resolved* model/margin — the
 * pure math shared by `creditEstimateForFeature` below and `run-llm.ts`'s
 * `reserveCredits` call. Taking the resolution as a parameter (rather than
 * each caller re-resolving it via `getModel`) is what makes issue #162's
 * "resolve once, thread through" invariant possible: `run-llm.ts` resolves
 * `getModel(feature)` exactly once per call, at the top, before
 * `reserveCredits`, and reuses that same triple for both the estimate and
 * (later) the settle — so a single call's reserve and settle always agree
 * on which preset served it, even if an admin edits that preset's margin
 * mid-call. Prices `MAX_OUTPUT_TOKENS[feature]` output tokens at the
 * resolved model's known rate via the existing `usageCost`/`model-pricing.ts`
 * chain (`ModelRate` -> `MODEL_PRICES` seed -> `FALLBACK_PRICE`, untouched by
 * this system), then applies the margin via `chargeableMicroUsd`.
 *
 * **`inputTokens` matters, and used to be hardcoded to zero.** This estimate
 * is what `reserveCredits` holds against the balance before the call starts
 * (a *zero*-or-below balance is the actual short-circuit now — see that
 * function's doc comment for why a merely-insufficient-for-the-estimate
 * balance no longer refuses the call) — so pricing only the output side
 * meant the hold, and therefore the ledger, was blind to the half of the
 * bill that actually dominates a chat turn: the prompt. On a long thread the
 * real cost came out a multiple of what was held, and while `settleHold`
 * always collects the true difference now (it's unclamped on the
 * extra-draw side), a hold that starts far short of the real prompt cost
 * still means the account's displayed balance doesn't reflect what a turn
 * is about to cost until settlement catches up after the fact. Callers that
 * know the prompt they're about to send (`runStreamText` from
 * `executeChatTurn`, which has just trimmed the history to a budget) pass
 * it so the estimate — and the balance check it feeds — stays close to
 * reality.
 *
 * `steps` covers a tool loop: every step re-sends the whole prompt and can
 * produce its own output, so an n-step turn costs roughly n times a
 * single-shot one. This is deliberately the *expected* step count, not
 * `stopWhen`'s ceiling — reserving for the worst case would refuse turns a
 * user could comfortably afford, and the hold is refunded on settle anyway.
 * Being in the right order of magnitude is the whole win here.
 */
export function estimateMilliCreditsForResolution(
  feature: Feature,
  modelId: string,
  marginPercent: number,
  { inputTokens = 0, steps = 1 }: { inputTokens?: number; steps?: number } = {},
): number {
  const effectiveSteps = Math.max(1, Math.ceil(steps));
  const cost = usageCost(modelId, {
    inputTokens: Math.max(0, Math.round(inputTokens)) * effectiveSteps,
    outputTokens: MAX_OUTPUT_TOKENS[feature] * effectiveSteps,
  });
  return milliCreditsForCostMicroUsd(chargeableMicroUsd(cost.microUsd, marginPercent));
}

/**
 * Pre-call credit estimate for a `Feature` on its own (issue #161) — resolves
 * `getModel(feature)` itself, for the rare caller that isn't also about to
 * make the call and settle it (e.g. a future cost-preview UI). **Not** used
 * by `run-llm.ts`'s hot path — see `estimateMilliCreditsForResolution`'s doc
 * comment for why that resolves once and threads the result through instead
 * of calling this.
 */
export async function creditEstimateForFeature(feature: Feature): Promise<number> {
  const { modelId, marginPercent } = await getModel(feature);
  return estimateMilliCreditsForResolution(feature, modelId, marginPercent);
}

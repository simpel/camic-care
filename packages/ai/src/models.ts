/**
 * Model selection and output budgets for every LLM call in the repo. This is
 * the only place a model gets chosen — see run-llm.ts.
 *
 * Model IDs are passed straight through to the Vercel AI SDK as
 * "provider/model" strings, which route via the Vercel AI Gateway
 * (AI_GATEWAY_API_KEY) rather than a provider-specific SDK. Verified against
 * the `GatewayModelId` catalog shipped in the installed `@ai-sdk/gateway`
 * package as of `ai@7.0.32` / `@ai-sdk/gateway@4.0.24`.
 *
 * Selection goes through a **tier**, not a per-feature model string. Every
 * feature declares the kind of work it is (`FEATURE_TIERS`) and each tier
 * names one model (`TIER_MODELS`), because the features split cleanly in two
 * and pinning eight separate strings hid that: seven of them are bounded
 * extraction over a small corpus that any cheap model handles, and one is an
 * open-ended conversation where the model's judgement is the product.
 *
 * Overrides, in the order getModel() checks them:
 * 1. `AI_MODEL_<FEATURE>` — one feature, one environment (e.g.
 *    `AI_MODEL_CHAT=anthropic/claude-sonnet-4.5` on Production only).
 * 2. `AI_MODEL_TIER_<TIER>` — everything on that tier at once, the knob for
 *    "try a better model for the conversational surfaces".
 * 3. `TIER_MODELS` below, which ships to every environment.
 *
 * Multi-provider is fine — this file and getModel() are also the source of
 * truth the /privacy page reads from (apps/web/app/privacy/models-used.tsx
 * renders getModel() per feature at request time), so changing a model here
 * or via an env var updates what that page tells users automatically. There's
 * no separate place that names a provider to keep in sync.
 */
import type { JSONValue } from "ai";
import { milliCreditsForCostMicroUsd } from "@repo/billing";
import { FALLBACK_PRICE, MODEL_PRICES } from "./model-pricing";

export type Feature =
  | "chat"
  | "insight_themes"
  | "insight_effectiveness"
  | "insight_patterns"
  | "report"
  | "summary"
  | "session_invite"
  | "checkin_tags"
  | "opening_greeting"
  | "formulation"
  | "intake_extraction";

/**
 * What kind of work a call is, which is what actually decides the model:
 * - `extraction` — bounded, templated work over a small corpus the code has
 *   already narrowed down: structured `generateObject` calls, a few sentences
 *   of prose from numbers that were computed in code, a handful of tags. The
 *   shape of the output is pinned by a zod schema and the grounding is
 *   supplied; there is very little for a bigger model to be better at.
 * - `conversation` — open-ended dialogue where the model chooses what to say,
 *   which of ~9 tools to call, and when to stop. Instruction-following and
 *   tool discipline *are* the feature here (see chat/system-prompt.ts), and
 *   they're exactly what the cheapest tier is worst at.
 */
export type ModelTier = "extraction" | "conversation";

export const FEATURE_TIERS: Record<Feature, ModelTier> = {
  chat: "conversation",
  insight_themes: "extraction",
  insight_effectiveness: "extraction",
  insight_patterns: "extraction",
  report: "extraction",
  // Distilling one in-app chat transcript into a short title + few-sentence
  // recap — bounded, templated extraction, same shape as the insights.
  summary: "extraction",
  // One call turning an already-detected pattern (computed in pure code, not
  // by the LLM — see apps/web/app/api/cron/session-invites/detect.ts) plus a
  // handful of numbers into an email subject/body and a session opening line.
  session_invite: "extraction",
  // Naming a handful of recurring things from a redacted corpus. Runs at most
  // once a month per user.
  checkin_tags: "extraction",
  // One sentence about the last 7 days of check-in activity, grounded in
  // numbers a query already computed — the same bounded-extraction shape as
  // the rest of this tier, just run on every plain landing instead of on a
  // schedule.
  opening_greeting: "extraction",
  // Condensing a person's intake notes into the paragraph that prefaces
  // every later conversation. Bounded extraction over supplied grounding —
  // the notes are already written, this only compresses them — but it runs
  // rarely (on completing an intake, and after an edit) and what it produces
  // is read on every turn thereafter.
  formulation: "extraction",
  intake_extraction: "extraction",
};

/**
 * The model behind each tier.
 *
 * - extraction: amazon/nova-micro (~$0.035 / $0.14 per Mtok in/out) — the
 *   cheapest text model in the catalogue by a wide margin, and enough for
 *   schema-pinned output over supplied grounding.
 * - conversation: openai/gpt-5-mini (~$0.25 / $2.00 per Mtok in/out). This
 *   tier was openai/gpt-5-nano, which is where the chat-quality problem
 *   started: nano would answer a feeling with a five-part written plan,
 *   ignore the brevity rules, and describe options in prose instead of
 *   calling present_choices. The step up buys instruction-following and
 *   tool-calling reliability, which is the whole feature. Chat replies are
 *   short and a turn's context is a redacted transcript, so the per-turn cost
 *   stays small even at 5x the per-token rate.
 */
export const TIER_MODELS: Record<ModelTier, string> = {
  extraction: "amazon/nova-micro",
  conversation: "openai/gpt-5-mini",
};

/**
 * Per-call output budget, applied to every step of a tool loop (not to the
 * turn as a whole).
 *
 * `chat` has deliberate slack in it. On a reasoning model the budget covers
 * *reasoning* tokens as well as the visible answer, so a cap sized to the
 * reply alone gets spent thinking and the answer stops mid-sentence — which
 * is exactly what a 2048 budget did here. Brevity is the system prompt's job
 * (see chat/system-prompt.ts) and `getProviderOptions` keeps the reasoning
 * cheap; this number only has to be high enough that hitting it means
 * something went wrong, which the chat route now surfaces as such.
 */
export const MAX_OUTPUT_TOKENS: Record<Feature, number> = {
  chat: 4096,
  insight_themes: 4096,
  insight_effectiveness: 2048,
  insight_patterns: 4096,
  report: 4096,
  summary: 512,
  session_invite: 512,
  checkin_tags: 256,
  opening_greeting: 256,
  formulation: 512,
  intake_extraction: 512,
};

/**
 * Millicredits held against a profile's balance before a call is made —
 * Phase 5's reserve->call->settle gate (see D4 in
 * docs/plans/credit-metering-hardening.md and `@repo/billing`'s
 * `reserveCredits`/`settleHold`). Input token count isn't cheaply known
 * before the call runs, so there's no way to estimate a call's full cost
 * up front; `MAX_OUTPUT_TOKENS` is the one number that *is* known, so each
 * estimate prices that budget alone, at the output rate of whichever model
 * this feature's tier resolves to via `TIER_MODELS` — deliberately the
 * shipped tier default, not `getModel()`'s env-overridden result, so the
 * estimate is a fixed, documented ceiling that doesn't shift under an
 * `AI_MODEL_*` override.
 *
 * Priced in millicredits (Phase 3, `milliCreditsForCostMicroUsd`), the same
 * unit `reserveCredits`/`settleHold` operate in — this must stay in sync
 * with whatever unit `CreditHold.milliCredits` is stored in, or a hold would
 * reserve 1000x too little (or too much) of the balance.
 *
 * This is a ceiling on the one *known* driver of cost, not a full prediction
 * of the call's real cost — a chat turn's input (system prompt + transcript
 * + tool schemas) is real spend this doesn't cover, and a tool-calling loop
 * can run several steps, each burning its own output budget, while the
 * estimate only covers one. That's fine: `settleHold` reconciles the
 * difference against the actual cost exactly once, after the call. Too
 * tight here would refuse a legitimate long turn before it starts; too loose
 * would tie up more of a user's balance than a call is likely to need.
 * Revisit against real `LlmUsage` percentiles if either bites (see the plan
 * doc's Open Question 1).
 */
export const CREDIT_ESTIMATES: Record<Feature, number> = Object.fromEntries(
  (Object.keys(MAX_OUTPUT_TOKENS) as Feature[]).map((feature) => {
    const model = TIER_MODELS[FEATURE_TIERS[feature]];
    const price = MODEL_PRICES[model] ?? FALLBACK_PRICE;
    const estimateMicroUsd = MAX_OUTPUT_TOKENS[feature] * price.output;
    return [feature, milliCreditsForCostMicroUsd(estimateMicroUsd)];
  }),
) as Record<Feature, number>;

function envVarFor(feature: Feature): string {
  return `AI_MODEL_${feature.toUpperCase()}`;
}

function tierEnvVarFor(tier: ModelTier): string {
  return `AI_MODEL_TIER_${tier.toUpperCase()}`;
}

/** Resolves the model for a feature: the per-feature env override, then the
 * per-tier one, then the tier's shipped default. */
export function getModel(feature: Feature): string {
  const tier = FEATURE_TIERS[feature];
  return process.env[envVarFor(feature)] || process.env[tierEnvVarFor(tier)] || TIER_MODELS[tier];
}

/**
 * Provider-specific request options for a feature's resolved model, keyed by
 * provider name the way the AI SDK expects them (`{ openai: {...} }`). The
 * keying is what makes this safe next to an `AI_MODEL_<FEATURE>` override:
 * a provider only ever reads its own key, so pointing a feature at a
 * different provider ignores these rather than erroring on them.
 *
 * GPT-5 models are the only ones tuned here, because they're the only ones
 * whose defaults actively fight what chat needs:
 * - `reasoningEffort: "low"` — reasoning tokens come out of the same budget
 *   as the answer (see MAX_OUTPUT_TOKENS), and a supportive-reflection reply
 *   is not a reasoning-heavy task. Deep thinking here buys nothing and costs
 *   both latency and the answer's own token headroom.
 * - `textVerbosity: "low"` — the model-level half of the short-reply
 *   contract the chat prompt asks for in words. Left at its default, GPT-5
 *   answers a feeling with a multi-section plan.
 */
export function getProviderOptions(
  feature: Feature,
): Record<string, Record<string, JSONValue>> | undefined {
  const model = getModel(feature);
  if (model.startsWith("openai/gpt-5")) {
    return { openai: { reasoningEffort: "low", textVerbosity: "low" } };
  }
  return undefined;
}

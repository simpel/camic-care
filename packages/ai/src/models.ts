/**
 * Per-feature model selection and output budgets for every LLM call in the
 * repo. This is the only place a model gets chosen — see run-llm.ts.
 *
 * Model IDs are passed straight through to the Vercel AI SDK as
 * "provider/model" strings, which route via the Vercel AI Gateway
 * (AI_GATEWAY_API_KEY) rather than a provider-specific SDK. Verified against
 * the `GatewayModelId` catalog shipped in the installed `@ai-sdk/gateway`
 * package as of `ai@7.0.32` / `@ai-sdk/gateway@4.0.24`.
 *
 * To swap a model, either edit DEFAULT_MODELS below (ships to every
 * environment) or set an `AI_MODEL_<FEATURE>` env var for a one-environment
 * override without a code change — e.g. `AI_MODEL_CHAT=anthropic/claude-sonnet-4.5`
 * on Production to try a pricier model for chat only. getModel() checks the
 * env var first, falling back to the default.
 *
 * Multi-provider is fine — DEFAULT_MODELS and getModel() are also the
 * source of truth the /privacy page reads from (apps/web/app/privacy/
 * models-used.tsx renders getModel() per feature at request time), so
 * changing a model here or via an env var updates what that page tells
 * users automatically. There's no separate place that names a provider
 * to keep in sync.
 *
 * Current defaults are picked for lowest cost per feature, not quality —
 * upgrade per-feature (env var or default) if output quality turns out to be
 * too weak for a given task:
 * - insight_* / report: amazon/nova-micro (~$0.035 / $0.14 per Mtok in/out).
 *   Structured extraction (generateObject) and short templated prose over a
 *   small bounded corpus — Nova Micro's sweet spot, and the cheapest text
 *   model in the catalog by a wide margin.
 * - chat: openai/gpt-5-nano (~$0.05 / $0.40 per Mtok in/out). Needs
 *   reliable multi-tool function-calling across a 7-tool set
 *   (buildChatTools) in an open-ended streaming conversation — OpenAI's
 *   small models have the most proven tool-calling track record of the
 *   cheap tier, worth the small premium over Nova Micro here.
 * - session_invite: amazon/nova-micro. One call turning an already-detected
 *   pattern (computed in pure code, not by the LLM — see
 *   apps/web/app/api/cron/session-invites/detect.ts) plus a handful of
 *   numbers into an email subject/body and a session opening line — short,
 *   templated, numbers-only grounding, the same shape report/insight
 *   generation already uses Nova Micro for.
 */
import type { JSONValue } from "ai";

export type Feature =
  | "chat"
  | "insight_themes"
  | "insight_effectiveness"
  | "insight_patterns"
  | "report"
  | "summary"
  | "session_invite"
  | "checkin_tags";

export const DEFAULT_MODELS: Record<Feature, string> = {
  chat: "openai/gpt-5-nano",
  insight_themes: "amazon/nova-micro",
  insight_effectiveness: "amazon/nova-micro",
  insight_patterns: "amazon/nova-micro",
  report: "amazon/nova-micro",
  // Distilling one in-app chat transcript into a short title + few-sentence
  // recap — bounded, templated extraction, the same shape reports/insights
  // use Nova Micro for, at the catalog's lowest cost.
  summary: "amazon/nova-micro",
  session_invite: "amazon/nova-micro",
  // Naming a handful of recurring things from a redacted corpus — bounded
  // extraction, the same shape as the insight features, at the catalog's
  // lowest cost. Runs at most once a month per user.
  checkin_tags: "amazon/nova-micro",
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
};

function envVarFor(feature: Feature): string {
  return `AI_MODEL_${feature.toUpperCase()}`;
}

/** Resolves the model for a feature: env var override, else the default. */
export function getModel(feature: Feature): string {
  return process.env[envVarFor(feature)] || DEFAULT_MODELS[feature];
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

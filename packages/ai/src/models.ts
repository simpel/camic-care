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
 * Anthropic-only by design — that's the one model provider actually in our
 * stack (billing, data-handling review, and the privacy page all assume
 * this), so "cheapest" here means cheapest *within* Anthropic's lineup, not
 * cheapest across every provider the Gateway happens to expose. Don't add
 * another provider's model as a default without confirming it's actually
 * meant to be part of the stack first.
 *
 * Current defaults are picked for lowest cost per feature, not quality —
 * upgrade per-feature (env var or default) if output quality turns out to be
 * too weak for a given task:
 * - insight_* / report: anthropic/claude-haiku-4.5 (~$1 / $5 per Mtok
 *   in/out). Structured extraction (generateObject) and short templated
 *   prose over a small bounded corpus — well within a Haiku-class model,
 *   and the cheapest Anthropic model in the catalog.
 * - chat: anthropic/claude-haiku-4.5 as well. Needs reliable multi-tool
 *   function-calling across a 7-tool set (buildChatTools) in an open-ended
 *   streaming conversation; Haiku handles tool calling fine, so there's no
 *   reason to default to the pricier Sonnet tier here. Bump to
 *   anthropic/claude-sonnet-4.5 (env var or default) if chat quality/tone
 *   turns out too weak at this tier.
 */
export type Feature =
  | "chat"
  | "insight_themes"
  | "insight_effectiveness"
  | "insight_patterns"
  | "report";

export const DEFAULT_MODELS: Record<Feature, string> = {
  chat: "anthropic/claude-haiku-4.5",
  insight_themes: "anthropic/claude-haiku-4.5",
  insight_effectiveness: "anthropic/claude-haiku-4.5",
  insight_patterns: "anthropic/claude-haiku-4.5",
  report: "anthropic/claude-haiku-4.5",
};

export const MAX_OUTPUT_TOKENS: Record<Feature, number> = {
  chat: 2048,
  insight_themes: 4096,
  insight_effectiveness: 2048,
  insight_patterns: 4096,
  report: 4096,
};

function envVarFor(feature: Feature): string {
  return `AI_MODEL_${feature.toUpperCase()}`;
}

/** Resolves the model for a feature: env var override, else the default. */
export function getModel(feature: Feature): string {
  return process.env[envVarFor(feature)] || DEFAULT_MODELS[feature];
}

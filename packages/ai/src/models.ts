/**
 * Model tiers and per-feature output budgets for every LLM call in the repo.
 *
 * Model IDs are passed straight through to the Vercel AI SDK as
 * "provider/model" strings, which route via the Vercel AI Gateway
 * (AI_GATEWAY_API_KEY) rather than a provider-specific SDK. Verified against
 * the `GatewayModelId` catalog shipped in the installed `@ai-sdk/gateway`
 * package (pulled in transitively by `ai`) — both slugs below are present
 * in that catalog as of `ai@7.0.32` / `@ai-sdk/gateway@4.0.24`.
 *
 * Cost tiers (per MTok in/out): fast = Haiku-class (~$1/$5), smart =
 * Sonnet-class (~$3/$15).
 */
export const MODELS = {
  fast: "anthropic/claude-haiku-4.5",
  smart: "anthropic/claude-sonnet-4.5",
} as const;

export type ModelTier = keyof typeof MODELS;

export type Feature =
  | "chat"
  | "insight_themes"
  | "insight_effectiveness"
  | "insight_patterns"
  | "report";

export const MAX_OUTPUT_TOKENS: Record<Feature, number> = {
  chat: 2048,
  insight_themes: 4096,
  insight_effectiveness: 2048,
  insight_patterns: 4096,
  report: 4096,
};

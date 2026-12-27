/**
 * The three insight kinds the paid-tier insights engine computes. Kept as a
 * small standalone module (no zod/prisma imports) so both this package and
 * consumers (packages/mcp, apps/web) can import just the identifiers without
 * pulling in the compute pipeline.
 */
export type InsightKind = "overview" | "themes" | "effectiveness" | "patterns";

export const INSIGHT_KINDS: InsightKind[] = ["overview", "themes", "effectiveness", "patterns"];

/**
 * Maps each insight kind to the /library/articles article slug(s) that
 * explain how it's computed — surfaced as "How this works" links next to
 * the insight cards (the insights_get chat tool) and usable anywhere else
 * that needs to link an insight back to its explainer without hard-coding
 * slugs.
 */
export const INSIGHT_ARTICLE_SLUGS: Record<InsightKind, string[]> = {
  overview: ["emotional-trajectory", "mood-patterns"],
  themes: ["themes-and-topics", "emotional-trajectory"],
  effectiveness: ["technique-effectiveness"],
  patterns: ["mood-patterns", "triggers-and-goals"],
};


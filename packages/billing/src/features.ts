/**
 * Pure feature-tier registry — no DB or Stripe imports, so it is safe to
 * import from client bundles (e.g. the pricing page's display copy).
 * The DB-backed `canAccessFeature(userId, feature)` lives in
 * `entitlements.ts` alongside `getEntitlements`.
 *
 * Every gateable capability in the product. Adding a feature here and to
 * `FEATURE_TIER` is all it takes to make it something the free/paid split
 * can move.
 */
export type Feature =
  | "techniques" // browse/search/read the techniques library (the only free feature)
  | "memory" // saving + recalling conversation summaries across sessions
  | "checkins" // saving + tracking 1-10 mood check-ins
  | "sessionHistory" // listing/reading saved sessions
  | "sessionAnalysis" // SQL pattern analysis over a user's own rows
  | "deepInsights" // AI insights: themes, effectiveness, patterns
  | "inAppChat" // the in-app AI chat (an alternative to Claude)
  | "progressReports" // emailed weekly/monthly narrative reports
  | "goalTracking" // listing/reviewing saved goals over time
  | "dashboard"; // the web dashboard view (charts, history)

export type Tier = "free" | "paid";

/**
 * THE single source of truth for which tier each capability belongs to.
 *
 * To move a feature between free and paid, change its value here and
 * nothing else: every gate — MCP read tools, web dashboard routes, and the
 * pricing page's free/paid columns — reads from this map.
 *
 * The free tier is deliberately "one-shot help": the user only gets
 * technique lookups, plus mood check-ins — check-ins are the product's free
 * habit loop (the in-app /you check-in widget, the MCP tool, and the chat
 * tool all write and read them for free). Everything else that accumulates
 * (memory, session history/analysis, insights, chat) stays paid, and for
 * those only the *reads* and the dashboard are gated: the write tools
 * (e.g. save_conversation_summary) still run silently for free users, so
 * their data accumulates in the background and their full history unlocks
 * the moment they upgrade.
 *
 * Note this answers tier access only. Features that spend LLM tokens
 * (`deepInsights`, `inAppChat`, `progressReports`) additionally need a
 * budget check (`canUseLlm` / `assertLlmAllowed`) — an orthogonal concern
 * layered on top of tier access, not encoded here.
 */
export const FEATURE_TIER: Record<Feature, Tier> = {
  techniques: "free",
  memory: "paid",
  checkins: "free",
  sessionHistory: "paid",
  sessionAnalysis: "paid",
  deepInsights: "paid",
  inAppChat: "paid",
  progressReports: "paid",
  goalTracking: "paid",
  dashboard: "paid",
};

/** The tier a feature currently belongs to. */
export function featureTier(feature: Feature): Tier {
  return FEATURE_TIER[feature];
}

/** Whether a feature is currently free (no subscription needed). */
export function isFreeFeature(feature: Feature): boolean {
  return FEATURE_TIER[feature] === "free";
}

/**
 * Does this entitlement state grant tier access to `feature`? Free
 * features are always accessible; paid features need `entitlements.paid`.
 * Takes a structural `{ paid }` so this module stays dependency-free —
 * pass an already-loaded `Entitlements` to avoid a redundant DB read.
 */
export function hasFeature(
  feature: Feature,
  entitlements: { paid: boolean },
): boolean {
  return isFreeFeature(feature) || entitlements.paid;
}

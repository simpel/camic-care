import type { Feature } from "@repo/ai";

/**
 * Admin-facing label per `Feature`, for the `/admin/models` feature-
 * assignment table — short and technical, distinct from
 * `src/features/privacy/models-used.tsx`'s `FEATURE_LABELS`, which is
 * user-facing prose for a different audience.
 */
export const ADMIN_FEATURE_LABELS: Record<Feature, string> = {
  chat: "In-app chat",
  insight_themes: "Insights — themes",
  insight_effectiveness: "Insights — effectiveness",
  insight_patterns: "Insights — patterns",
  report: "Progress reports",
  summary: "Session summaries",
  session_invite: "Session-invite copy",
  session_title: "Session title generation",
  checkin_tags: "Check-in tag vocabulary",
  opening_greeting: "Opening greeting",
  formulation: "Intake formulation",
  intake_extraction: "Intake extraction",
  topic_shift: "Topic-shift detection",
  technique_suggestion: "Technique/session suggestion signal",
  session_topic_brief: "Session context brief",
  technique_cue_draft: "Technique cue drafting (content authoring)",
  chat_eval: "Chat-guardrails eval harness",
};

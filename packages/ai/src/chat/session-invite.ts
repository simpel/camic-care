import "server-only";
import { analyzeSessions, type MoodStats } from "@repo/db/queries";
import { formatTagPhrase } from "@repo/db/constants";
import { z } from "zod";
import { runGenerateObject, type Defer } from "../run-llm";

/** Same 90-day window `generateReportContent` (packages/ai/src/reports/
 * generate.ts) reads for its own mood grounding, so a session invite and a
 * progress report generated around the same time are grounded in the same
 * numbers. */
const MOOD_WINDOW_DAYS = 90;

/**
 * The pattern a session invite is grounded in — deliberately a plain
 * structural mirror of `DetectedPattern` in
 * apps/web/app/api/cron/session-invites/detect.ts (the cron-local
 * *policy* that decides whether a pattern is strong enough to invite
 * someone into a session) rather than an import from it: this package
 * cannot depend on the app, and the pattern itself is code-computed, never
 * LLM output, so there's nothing about it this type needs to hide.
 */
export type SessionInvitePattern =
  | { kind: "early_warning" }
  | { kind: "tag_correlation"; tag: string; avgRating: number; checkinCount: number };

const SessionInviteCopySchema = z.object({
  subject: z.string().min(1),
  emailBody: z.string().min(1),
  sessionOpener: z.string().min(1),
});

export type SessionInviteCopy = z.infer<typeof SessionInviteCopySchema>;

/**
 * Everything the model is allowed to ground the copy in — the already-
 * detected pattern (numbers/enum values only, no free text) plus the same
 * windowed mood stats `generateReportContent` grounds its report in. No
 * corpus, no session notes, no PII: this mirrors that function's
 * `GroundingData` in spirit (compact JSON, numbers only) but is narrower,
 * since a session invite has nothing to say beyond "here's the pattern,
 * here's the number".
 */
type GroundingData = {
  pattern:
    | { kind: "early_warning" }
    | { kind: "tag_correlation"; tagLabel: string; avgRating: number; checkinCount: number };
  mood: MoodStats;
};

function buildPrompt(data: GroundingData): string {
  const patternDescription =
    data.pattern.kind === "early_warning"
      ? "A pure-code trend detector (not you) found that this user's mood check-ins over " +
        "the trailing 7 days average meaningfully lower than the 7 days before that — a " +
        "real dip, already confirmed in code, not something you need to verify or restate " +
        "as a raw number."
      : `A pure-code detector (not you) found that this user's check-ins tagged ` +
        `"${data.pattern.tagLabel}" average lower than their check-ins overall — ` +
        `${data.pattern.checkinCount} check-ins carry that tag, averaging ` +
        `${data.pattern.avgRating.toFixed(1)}/10.`;

  return [
    "You are writing two short pieces of copy for a user of a self-guided therapy-technique " +
      "app: an email inviting them to start a session with the app's in-app chat companion, " +
      "and that companion's own opening line if they accept. This invite exists only because " +
      "a pattern was already detected in their own logged mood check-ins — never because of " +
      "a schedule — so the copy should feel like it's responding to something real, not " +
      "prospecting for engagement.",
    "",
    "Pattern detected:",
    patternDescription,
    "",
    "Additional grounding (the user's windowed mood stats, JSON, numbers only):",
    JSON.stringify(data.mood),
    "",
    "Rules:",
    "- Ground every claim ONLY in the pattern description and numbers above. Never invent a " +
      "specific rating, streak, date, or past conversation — you have no access to any of " +
      "that, only what's given here.",
    "- Never diagnose, name a condition, or suggest medication/treatment. This is a " +
      "reflective nudge, not clinical advice — match the register of \"it might be a good " +
      "time to consider reaching out for support\", never an alarm.",
    '- Address the person directly as "you" — never invent or use a name.',
    "- Tone: warm, non-clinical, low-pressure. The user can always ignore this — never guilt " +
      "or pressure them into starting a session.",
    "- `subject`: a short, warm email subject line. No clickbait, no emoji, no alarm language.",
    "- `emailBody`: 2-4 sentences for the email itself — name what was noticed (in the terms " +
      "given above, never a raw number pulled from `mood` unless the pattern description " +
      "already states it), and invite them to start a session, framed as an open invitation " +
      "rather than an instruction.",
    "- `sessionOpener`: the in-app chat companion's *first* message if the user accepts — " +
      "there is no prior turn for it to react to, so it must stand alone. Keep it to one or " +
      "two short, warm sentences, the same register as a supportive check-in greeting — " +
      "an opening beat, not a recap of the email.",
  ].join("\n");
}

/**
 * The one LLM call behind a session invite: turns an already-detected,
 * pure-code pattern into an email subject/body plus the session's opening
 * line. Callers (apps/web/app/api/cron/session-invites/route.tsx) still go
 * through `runGenerateObject` here rather than the raw AI SDK — this
 * function does no entitlement check or usage recording of its own.
 */
export async function generateSessionInviteCopy(
  userId: string,
  pattern: SessionInvitePattern,
  opts?: { defer?: Defer },
): Promise<SessionInviteCopy> {
  const { mood } = await analyzeSessions(userId, MOOD_WINDOW_DAYS);

  const data: GroundingData = {
    pattern:
      pattern.kind === "early_warning"
        ? { kind: "early_warning" }
        : {
            kind: "tag_correlation",
            // The raw tag can be slug-shaped (`sleep_troubles`); the model
            // quotes this back into copy the user reads, so hand it the
            // human form.
            tagLabel: formatTagPhrase(pattern.tag),
            avgRating: pattern.avgRating,
            checkinCount: pattern.checkinCount,
          },
    mood,
  };

  return runGenerateObject({
    userId,
    feature: "session_invite",
    schema: SessionInviteCopySchema,
    prompt: buildPrompt(data),
    defer: opts?.defer,
  });
}

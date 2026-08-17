import "server-only";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { embedText } from "../technique-embedding";
import {
  DEFAULT_SESSIONS_LIST_LIMIT,
  MAX_SESSIONS_LIST_LIMIT,
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  MIN_MOOD_RATING,
  MAX_MOOD_RATING,
  MAX_GOALS_LIST_LIMIT,
  searchTechniques,
  getTechnique,
  resolveTechniqueRef,
  techniqueSessionOpener,
  listUnifiedSessions,
  getUnifiedSession,
  analyzeSessions,
  DEFAULT_ANALYSIS_WINDOW_DAYS,
  saveMoodCheckin,
  saveThreadSummary,
  createSessionThread,
  listConversationSummaries,
  saveGoal,
  listGoals,
  deleteGoal,
  updateGoalStatus,
  completeSessionThread,
  appendSessionCompletionNotice,
  listRecentCheckins,
  getCheckinTrend,
  listNarrativeReports,
  DEFAULT_RECENT_CHECKINS_LIMIT,
  MAX_CHECKINS_LIST_LIMIT,
  DEFAULT_CHECKIN_TREND_WINDOW_DAYS,
  MAX_CHECKIN_TREND_WINDOW_DAYS,
  DEFAULT_REPORTS_LIST_LIMIT,
  MAX_REPORTS_LIST_LIMIT,
  saveProfileFacts,
  saveIntakeNote,
  getCoveredIntakeTopics,
  completeIntake,
  getSubscriptionWithTier,
  listExercisesForTechnique,
  listAllExercises,
  saveExerciseSubmission,
} from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
import {
  INTAKE_TOPICS,
  INTAKE_TOPIC_SLUGS,
  isIntakeComplete,
  remainingIntakeTopics,
} from "./intake-topics";
// Imported from the module rather than @repo/ai/insights' barrel: the barrel
// also pulls in the compute pipeline, and this only ever reads the cache.
import { getCachedInsightWithMeta } from "../insights/get-insight";
import type { InsightKind } from "../insights/kinds";

const DEFAULT_APP_URL = "http://localhost:3000";

/**
 * Builds an absolute URL to a page on the web app. Mirrors
 * packages/mcp/src/site-url.ts (kept as a local, dependency-free helper
 * here rather than importing from @repo/mcp, since chat tools shouldn't
 * pull in the MCP package just for a URL formatter).
 */
function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_APP_URL;
}

function siteUrl(path: string): string {
  return `${appUrl()}${path}`;
}

function techniqueUrl(slug: string): string {
  return siteUrl(`/library/techniques/${slug}`);
}

/** Falls back to the raw id for a pre-backfill legacy row with no slug yet. */
function sessionUrl(id: string, slug?: string | null): string {
  return siteUrl(`/sessions/${slug ?? id}`);
}

function threadUrl(threadId: string, slug?: string | null): string {
  return siteUrl(`/sessions/${slug ?? threadId}`);
}

/** Canonical link for a session: both "app" and "claude" sessions resolve
 * under the same unified /sessions/{slug} route — one identity per
 * conversation across every surface. An "app" session's own `slug`
 * describes the summary row, not the live thread, so `threadSlug` (the
 * linked ChatThread's own slug) is used there instead. Mirrors @repo/mcp's
 * sessionUrlFor. */
function sessionUrlFor(session: {
  id: string;
  slug?: string | null;
  threadId: string | null;
  threadSlug?: string | null;
}): string {
  return session.threadId
    ? threadUrl(session.threadId, session.threadSlug)
    : sessionUrl(session.id, session.slug);
}

/** The main thread's own page — where a completed session hands back to. */
function mainThreadUrl(): string {
  return siteUrl("/");
}

/** The literal tuple z.enum needs, pinned to InsightKind so adding a kind to
 * @repo/ai/insights/kinds without adding it here is a type error. */
const INSIGHT_KIND_VALUES = [
  "overview",
  "themes",
  "effectiveness",
  "patterns",
] as const satisfies readonly InsightKind[];

/** The literal tuple z.enum needs for `intake_note_save`'s topic. Kept in
 * step with INTAKE_TOPICS by the assertion below rather than by eye: adding a
 * topic to the vocabulary without listing it here fails the build. */
const INTAKE_TOPIC_SLUG_VALUES = [
  "presenting",
  "history",
  "care",
  "risk",
  "context",
  "support",
  "coping",
  "goals",
] as const;

if (
  INTAKE_TOPIC_SLUG_VALUES.length !== INTAKE_TOPIC_SLUGS.length ||
  !INTAKE_TOPIC_SLUGS.every((slug) =>
    (INTAKE_TOPIC_SLUG_VALUES as readonly string[]).includes(slug),
  )
) {
  throw new Error(
    "intake topic vocabulary and the chat tool's enum have drifted — update INTAKE_TOPIC_SLUG_VALUES in tools.ts",
  );
}

/** Cap on one intake note. A few sentences per topic is the shape asked for;
 * the limit is what stops a model from pasting the whole conversation back
 * into a field that gets read on every future turn. */
const MAX_INTAKE_NOTE_LENGTH = 1200;

/**
 * The in-app chat's tool surface, mirroring packages/mcp/src/server.ts's
 * tool registrations (same zod input shapes, same delegation to
 * @repo/db/queries, same consent language) so chat behaves consistently
 * with the MCP connector. Deliberately a subset of the MCP surface —
 * sessions_analyze isn't exposed here.
 *
 * The exceptions are `present_choices` and `request_mood_rating`, which have
 * no MCP counterpart and never will: they fetch nothing, and exist purely so
 * the model can hand the app's chat UI something to render as buttons (see
 * chat-client.tsx). An external MCP client has no button row to put them in.
 * Those two are the *only* UI-only tools, and the pattern deliberately stops
 * there (#116): the read-only data tools below — `goals_list`,
 * `checkins_trend`, `checkins_list`, `reports_list`, `insights_get` — are
 * rendered as inline cards straight off their own output, dispatched by tool
 * name in `chat-client.tsx`'s CHAT_CARDS map. There is no paired
 * "render_x" tool for any of them, so **the output shape of these five is a
 * UI contract as much as a model-facing one**: changing a field means
 * changing its card. There's no per-tool paid gating here either — usage is
 * enforced by credits-based billing, not by flags on individual tools.
 *
 * `threadKind` gates the surface at both ends. `session_complete` (#117) is
 * only built for a `kind: "session"` thread, so the model can never close a
 * conversation that has no end state; its output is a UI contract too — the
 * wrap-up card renders straight off it, same as the read-only cards. The
 * intake tools (`profile_save`, `intake_note_save`, `intake_complete`) are
 * the mirror image, built only for the main thread: getting to know someone
 * belongs in the ongoing conversation, not inside a focused exercise they
 * opened to practise one technique.
 *
 * The intake tools have no MCP counterpart, and that's deliberate rather
 * than an oversight in the parity @repo/mcp otherwise keeps: the intake is a
 * first-run moment of *this app's* main thread, with a page here where
 * someone can read and correct what it recorded. An external MCP client has
 * neither.
 *
 * Unlike the MCP handler (stateless, userId threaded through
 * AsyncLocalStorage), this runs inside an authenticated Next.js API route
 * that already knows the caller, so `userId` is just a closure variable.
 */
/** Which thread this turn is running against. Mirrors ChatThreadKind
 * without importing Prisma's enum — the only thing the tool set does with
 * it is decide whether the session-only tools are on the table. */
export type ChatThreadKindName = "main" | "session";

/** Maximum length of a session's wrap-up (`session_complete`'s
 * `outcomeSummary`) — a couple of sentences, not a report. */
export const MAX_OUTCOME_SUMMARY_LENGTH = 400;

export type BuildChatToolsOptions = {
  userId: string;
  threadId: string;
  threadSlug: string | null;
  threadKind?: ChatThreadKindName;
  /** Whether this person's intake is still open. Gates `intake_complete`
   * alone — the two saving tools stay available for good, since a fact
   * volunteered in month three deserves to land as much as one given on
   * day one. */
  intakeOpen?: boolean;
  /** True when this turn's system prompt carries `buildSuggestionSignalDirective()`
   * (execute.ts's `thisTurnShouldSuggest`, main thread only) — the one case
   * `sessions_start` restricts a generic (no `techniqueSlug`) call, so the
   * directive-driven path can't shortcut straight to generic. An explicit,
   * user-initiated generic session request outside of a suggestion-signal
   * turn is never affected. */
  suggestionDirectiveActive?: boolean;
  /** Whether this window already has a `techniques_search` call that came
   * back with zero results (`emptySearchAlreadyAttemptedInWindow`,
   * `./suggestion-signal.ts`) — the condition that lifts the
   * `suggestionDirectiveActive` restriction above, once a real search
   * attempt (and a turn spent asking the user for more) has already come
   * up empty for this topic. */
  emptySearchAlreadyInWindow?: boolean;
};

export function buildChatTools({
  userId,
  threadId,
  threadSlug,
  threadKind = "main",
  intakeOpen = false,
  suggestionDirectiveActive = false,
  emptySearchAlreadyInWindow = false,
}: BuildChatToolsOptions): ToolSet {
  const tools: ToolSet = {
    techniques_search: tool({
      description:
        "Find therapy techniques by keyword, client situation, area, or school. " +
        "`query` matches semantically against name, description, and trigger example " +
        "phrases (e.g. 'client keeps replaying a mistake' can match a technique whose " +
        "trigger example is phrased differently, or a completely different topic the " +
        "catalog happens to cover by meaning rather than shared words). An empty result " +
        "means no catalogue technique genuinely fits — don't retry with a narrower " +
        "query, treat it as a real answer (see the generic-session fallback below). " +
        "Returns a short list — call techniques_get with a slug for the full technique. " +
        "Each result includes a `url` to that technique's page on the website — link " +
        "the name to it (markdown link) when you mention a technique by name.",
      inputSchema: z.object({
        query: z
          .string()
          .optional()
          .describe("Keyword or client situation to match, e.g. 'rumination after conflict'"),
        area: z.string().optional().describe("Filter by area name"),
        school: z.string().optional().describe("Filter by school name"),
      }),
      execute: async ({ query, area, school }) => {
        const queryEmbedding = query ? await embedText(query) : undefined;
        const results = await searchTechniques({ queryEmbedding, area, school });
        return results.map((r) => ({ ...r, url: techniqueUrl(r.slug) }));
      },
    }),

    techniques_get: tool({
      description:
        "Fetch the full technique record by slug: prompt template, fillable " +
        "variables, indications/contraindications, and trigger examples. Call " +
        "techniques_search first to find the slug. Includes a `url` to the " +
        "technique's page on the website — link to it when you name the technique.",
      inputSchema: z.object({
        slug: z.string().describe("Technique slug, from techniques_search"),
      }),
      execute: async ({ slug }) => {
        const technique = await getTechnique(slug, userId, "app");
        if (!technique) {
          return { error: `No technique found for slug "${slug}"` };
        }
        return { ...technique, url: techniqueUrl(technique.slug) };
      },
    }),

    sessions_list: tool({
      description:
        "List this user's sessions across both surfaces — saved Claude " +
        "conversations and in-app technique sessions — most recent first: id, " +
        "title, status ('in_progress'/'completed'), technique (if any), and when " +
        "it was last active (no summary text, to keep this cheap when there are " +
        "many). Call this when the user wants to browse or review their session " +
        "history, e.g. 'what have we talked about?' or 'show me my past sessions'. " +
        "Call sessions_get with an id for the full summary. Each entry includes a " +
        "`url` to that session on the website — link the title to it (markdown " +
        "link) when you refer back to it.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_SESSIONS_LIST_LIMIT)
          .optional()
          .describe(
            `Max number of sessions to return (default ${DEFAULT_SESSIONS_LIST_LIMIT}, max ${MAX_SESSIONS_LIST_LIMIT})`,
          ),
      }),
      execute: async ({ limit }) => {
        const sessions = await listUnifiedSessions(userId, limit);
        return sessions.map((s) => ({
          id: s.id,
          title: s.title,
          createdAt: s.date.toISOString(),
          status: s.status,
          technique: s.technique,
          url: sessionUrl(s.id, s.slug),
        }));
      },
    }),

    sessions_get: tool({
      description:
        "Fetch the full title and summary of one past session by id, from either " +
        "surface — a saved Claude conversation or an in-app technique session. Call " +
        "sessions_list first to find the id. An in-progress technique session has no " +
        "summary yet — the `status` field says which. Includes a `url` to this " +
        "session on the website — link the title to it when you refer back to it.",
      inputSchema: z.object({
        id: z.string().min(1).describe("Session id, from sessions_list"),
      }),
      execute: async ({ id }) => {
        const result = await getUnifiedSession(userId, id);
        if (result.status === "not_found") {
          return { error: `No session found for id "${id}".` };
        }
        const { session } = result;
        return {
          id: session.id,
          title: session.title,
          summary: session.outcomeSummary ?? "This session is still in progress; no summary yet.",
          createdAt: session.date.toISOString(),
          status: session.status,
          technique: session.technique,
          url: sessionUrl(session.id, session.slug),
        };
      },
    }),

    sessions_start: tool({
      description:
        "Start a focused practice session on a specific technique or a custom topic, once you and " +
        "the user have agreed on it. This opens a separate session thread for that practice; don't call it " +
        "just to mention a practice exists. If you are starting a session for a known catalogue technique, " +
        "pass its `techniqueSlug`. If you are starting a generic or custom session (e.g. because no catalogue " +
        "technique matched their need), leave `techniqueSlug` empty and pass a descriptive `title` instead " +
        "(e.g. 'Sleep grounding practice'). A session thread starts with none of this conversation's history — " +
        "pass `context` (a sentence or two, your own words) summarizing what's going on and why this fits, " +
        "whenever the main thread already has that; it becomes part of the session's opening message so the " +
        "exercise starts from what's already known instead of asking again. Leave it empty only when there's " +
        "genuinely nothing yet to summarize. The result includes a `url` to the session.",
      inputSchema: z.object({
        techniqueSlug: z.string().optional().describe("Technique slug, from techniques_search or techniques_get. Leave empty for generic sessions."),
        title: z.string().optional().describe("Short title for a generic practice session if techniqueSlug is empty."),
        context: z
          .string()
          .optional()
          .describe(
            "One or two sentences, in your own words, on what's going on and why this technique fits — " +
              "drawn from the conversation so far. Becomes part of the session's opening message.",
          ),
      }),
      execute: async ({ techniqueSlug, title, context }) => {
        // Generic-as-last-resort, enforced rather than just asked for
        // (see suggestionDirectiveActive's doc comment above) — but only
        // ever a floor, not a target: this blocks the zero-effort case
        // (jumping to generic in the very first turn, with no search
        // attempted yet), not anything past it. Once a real search has
        // come back empty once, the call is allowed — how many rounds of
        // asking happen before the model actually reaches for it is its
        // own judgment call, not something this gate paces out. Doesn't
        // apply outside a suggestion-signal turn — an explicit "let's
        // just do something, no need to look it up" request is untouched.
        if (!techniqueSlug && suggestionDirectiveActive && !emptySearchAlreadyInWindow) {
          return {
            error:
              "Not yet — this needs a real search first (techniques_search) with what's been " +
              "described so far. If it comes back empty, don't retry this call immediately: ask " +
              "for a concrete detail (a specific situation, thought, or moment) and keep going for " +
              "as many rounds as that's genuinely still surfacing something new — sometimes one " +
              "follow-up is enough, sometimes it takes several. A generic session becomes available " +
              "once a search has come up empty here, but only reach for it once asking has actually " +
              "stopped helping, not the instant it's technically allowed.",
          };
        }

        let techniqueId: string | null = null;
        let techniqueName = title ?? "Practice session";
        let opener = context ? `Let's begin: ${techniqueName}. ${context}` : `Let's begin: ${techniqueName}.`;

        if (techniqueSlug) {
          const technique = await resolveTechniqueRef(techniqueSlug);
          if (!technique) {
            return { error: `No technique found for slug "${techniqueSlug}"` };
          }
          techniqueId = technique.id;
          techniqueName = technique.name;
          opener = techniqueSessionOpener(technique.name, technique.tagline, technique.bestForSummary, context);
        }

        try {
          const created = await createSessionThread(userId, {
            parentThreadId: threadId,
            techniqueId,
            techniqueName,
            opener,
          });
          return {
            threadId: created.id,
            slug: created.slug,
            title: created.title,
            techniqueName,
            techniqueSlug: techniqueSlug ?? null,
            // True when an unfinished session was picked back up (#101) —
            // the UI says "in progress / Resume" rather than "started", and
            // loads the transcript the user already has in there.
            resumed: created.resumed,
            url: threadUrl(created.id, created.slug),
            // Persisted as the session's first message when it's new (see
            // createSessionThread) — surfaced here too so the client can
            // seed the dialog with it immediately, without a fetch.
            opener: created.resumed ? null : opener,
          };
        } catch (err) {
          console.error("[chat] failed to start session thread", err);
          return { error: "Could not start a session right now." };
        }
      },
    }),

    sessions_analyze: tool({
      description:
        "Pattern-level view across the user's history over a time window: how " +
        "many sessions were saved, how many techniques were used, the " +
        "breakdown of technique usage by therapeutic school (e.g. CBT vs DBT vs " +
        "ACT), and whether usage is trending up, down, or steady versus the " +
        "prior equal-length window. Call this instead of reading many sessions " +
        "one by one when the user asks something like 'what patterns do you " +
        "see?', 'what approach have we been leaning on?', or 'how am I doing " +
        "overall?'. Note the school breakdown reflects which techniques were " +
        "used, not the content of saved summaries — there's no reliable way to " +
        "classify freeform summary text by school. Also reports the user's " +
        "average mood check-in (1-10, from checkins_save) for the window versus " +
        "the prior one, so you can see whether they're actually feeling better " +
        "over time, not just how much they've been using techniques.",
      inputSchema: z.object({
        windowDays: z
          .number()
          .int()
          .min(1)
          .max(365)
          .optional()
          .describe(
            `Size of the analysis window in days (default ${DEFAULT_ANALYSIS_WINDOW_DAYS})`,
          ),
      }),
      execute: async ({ windowDays }) => {
        const analysis = await analyzeSessions(userId, windowDays);
        return { ...analysis, url: mainThreadUrl() };
      },
    }),

    checkins_save: tool({
      description:
        "Record how the user is feeling right now as a single 1-10 rating (1 = " +
        "very low/distressed, 5-6 = okay/neutral, 10 = very good), with an optional " +
        "short note in their words. Call this when you've asked something like " +
        "'how are you feeling right now, 1 to 10?' and the user answers, or " +
        "whenever they spontaneously report their current mood. This is a " +
        "lightweight outcome signal tracked over time, so prefer capturing it in " +
        "the moment over batching. Only save a rating the user actually gave — " +
        "don't infer or invent one.",
      inputSchema: z.object({
        rating: z
          .number()
          .int()
          .min(MIN_MOOD_RATING)
          .max(MAX_MOOD_RATING)
          .describe("How the user feels right now, 1-10 (1 very low, 5-6 neutral, 10 very good)"),
        note: z
          .string()
          .max(500)
          .optional()
          .describe("Optional short note in the user's own words, if they gave one"),
        tags: z
          .string()
          .max(24)
          .array()
          .max(4)
          .optional()
          .describe(
            "Optional 2-3 short free-form tags for what may have contributed, if the user mentions them naturally — don't force a checklist. Reuse the person's own words; these are matched against the tags they use in the app, so 'work' and 'work stress' should not both be invented for the same thing",
          ),
      }),
      execute: async ({ rating, note, tags }) => {
        const saved = await saveMoodCheckin(userId, { rating, note, tags, source: "app" });
        return { ...saved, createdAt: saved.createdAt.toISOString() };
      },
    }),

    goals_save: tool({
      description:
        "Persist a goal the user is working toward so it can be tracked over " +
        "time. Call this when the user states a goal in their own words (e.g. " +
        "'I want to get back to running', 'I'm trying to be less reactive with " +
        "my partner'), or reports movement on one they mentioned before — offer " +
        "to save or update it, don't do it silently. Set `status` to how far " +
        "along it is: 'mentioned' (just stated, no visible progress yet — the " +
        "default), 'progressing' (some movement), or 'achieved' (they've reached " +
        "it). Only save a goal the user actually stated — never invent one or " +
        "infer it from tone.",
      inputSchema: z.object({
        label: z
          .string()
          .min(1)
          .describe("The goal in the user's own words, short (e.g. 'get back to running')"),
        status: z
          .enum(["mentioned", "progressing", "achieved"])
          .optional()
          .describe(
            "How far along the goal is: 'mentioned' (default), 'progressing', or 'achieved'",
          ),
      }),
      execute: async ({ label, status }) => {
        // A chat-tool call is inherently the assistant offering to save
        // something surfaced in conversation, so source is always
        // "extracted" here (never "manual", which is the direct-entry path).
        const saved = await saveGoal(userId, { label, status, source: "extracted" });
        return {
          ...saved,
          firstMentioned: saved.firstMentioned.toISOString(),
          lastMentioned: saved.lastMentioned.toISOString(),
          createdAt: saved.createdAt.toISOString(),
        };
      },
    }),

    goals_list: tool({
      description:
        "List this user's saved goals, most recent first — label, status " +
        "('mentioned'/'progressing'/'achieved'), and when each was first and " +
        "last mentioned. Call this when the user wants to review what they've " +
        "been working toward, e.g. 'what goals have I set?' or 'how am I doing " +
        "on my goals?'.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_GOALS_LIST_LIMIT)
          .optional()
          .describe(`Max number of goals to return (default 20, max ${MAX_GOALS_LIST_LIMIT})`),
      }),
      execute: async ({ limit }) => {
        const goals = await listGoals(userId, limit);
        return {
          paid: true as const,
          goals: goals.map((g) => ({
            ...g,
            firstMentioned: g.firstMentioned.toISOString(),
            lastMentioned: g.lastMentioned.toISOString(),
            createdAt: g.createdAt.toISOString(),
          })),
        };
      },
    }),

    goals_delete: tool({
      description:
        "Delete a saved goal. Call this when the user asks to remove or drop a " +
        "goal they no longer want tracked. Only delete a goal the user " +
        "explicitly asked to remove — confirm which one if there's any " +
        "ambiguity, and call goals_list first if you don't already have its id.",
      inputSchema: z.object({
        id: z.string().min(1).describe("The id of the goal to delete"),
      }),
      execute: async ({ id }) => {
        const deleted = await deleteGoal(userId, id);
        return { id, deleted };
      },
    }),

    goals_update_status: tool({
      description:
        "Update how far along a saved goal is. Call this when the user reports " +
        "movement on a goal they already saved, or explicitly asks to change its " +
        "status — set 'progressing' for movement, 'achieved' once they've reached " +
        "it, or back to 'mentioned' if it hasn't started. Use goals_list first if " +
        "you don't already have the goal's id.",
      inputSchema: z.object({
        id: z.string().min(1).describe("The id of the goal to update"),
        status: z
          .enum(["mentioned", "progressing", "achieved"])
          .describe("The goal's new status"),
      }),
      execute: async ({ id, status }) => {
        const updated = await updateGoalStatus(userId, id, status);
        if (!updated) return { error: "Goal not found." };
        return {
          ...updated,
          firstMentioned: updated.firstMentioned.toISOString(),
          lastMentioned: updated.lastMentioned.toISOString(),
          createdAt: updated.createdAt.toISOString(),
        };
      },
    }),

    checkins_trend: tool({
      description:
        "How the user's mood has moved over a window: the average rating, the " +
        "direction against the window before it ('up'/'down'/'steady', or 'new' " +
        "when there's nothing to compare against), and a per-day series. Call " +
        "this when the user asks how they've been doing lately, whether things " +
        "are getting better, or wants to see their trend — not for the raw list " +
        "of individual check-ins (that's checkins_list). The chat renders the " +
        "result as a card, so speak to what it shows rather than reading the " +
        "numbers back one by one.",
      inputSchema: z.object({
        windowDays: z
          .number()
          .int()
          .min(1)
          .max(MAX_CHECKIN_TREND_WINDOW_DAYS)
          .optional()
          .describe(
            `How many days back to look (default ${DEFAULT_CHECKIN_TREND_WINDOW_DAYS}, max ${MAX_CHECKIN_TREND_WINDOW_DAYS})`,
          ),
      }),
      execute: async ({ windowDays }) => {
        return await getCheckinTrend(userId, windowDays);
      },
    }),

    checkins_list: tool({
      description:
        "List the user's most recent mood check-ins, newest first — rating, any " +
        "note they left, and the tags on it. Call this when the user wants to " +
        "look back at specific check-ins ('what did I log last week?', 'show me " +
        "my check-ins'); for the shape of the trend rather than the individual " +
        "entries, use checkins_trend.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_CHECKINS_LIST_LIMIT)
          .optional()
          .describe(
            `Max number of check-ins to return (default ${DEFAULT_RECENT_CHECKINS_LIMIT}, max ${MAX_CHECKINS_LIST_LIMIT})`,
          ),
      }),
      execute: async ({ limit }) => {
        const checkins = await listRecentCheckins(userId, limit);
        return {
          checkins: checkins.map((c) => ({
            ...c,
            createdAt: c.createdAt.toISOString(),
          })),
        };
      },
    }),

    reports_list: tool({
      description:
        "List the progress reports already generated and emailed to this user, " +
        "newest period first — cadence, the period each covers, and its subject " +
        "line. Call this when the user asks about their reports or what the last " +
        "one said. **Read-only**: this never generates a report, so if the list " +
        "is empty, say so plainly (their first one arrives on the normal " +
        "schedule) rather than offering to make one now.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_REPORTS_LIST_LIMIT)
          .optional()
          .describe(
            `Max number of reports to return (default ${DEFAULT_REPORTS_LIST_LIMIT}, max ${MAX_REPORTS_LIST_LIMIT})`,
          ),
      }),
      execute: async ({ limit }) => {
        const reports = await listNarrativeReports(userId, limit);
        return {
          reports: reports.map((r) => ({
            ...r,
            periodStart: r.periodStart.toISOString(),
            periodEnd: r.periodEnd.toISOString(),
            sentAt: r.sentAt?.toISOString() ?? null,
            createdAt: r.createdAt.toISOString(),
          })),
        };
      },
    }),

    insights_get: tool({
      description:
        "Fetch one of the user's computed insights: 'overview' (synthesized " +
        "1-sentence lay of the land answering 'How am I doing?' plus root drivers " +
        "answering 'Why am I like this?'), 'themes' (recurring topics and trajectory), " +
        "'effectiveness' (technique mood impact), or 'patterns' (weekday/trigger patterns). " +
        "Prefer 'overview' when the user asks how they are doing overall. One kind per call.",
      inputSchema: z.object({
        kind: z
          .enum(INSIGHT_KIND_VALUES)
          .describe("Which insight to fetch: 'overview', 'themes', 'effectiveness', or 'patterns'"),
      }),
      execute: async ({ kind }) => {
        // Cache-only read — never computes. Freshness comes from the daily
        // insights-refresh cron, not from this call.
        const result = await getCachedInsightWithMeta(userId, kind);
        if (!result) {
          return { kind, empty: true as const };
        }
        return {
          kind,
          empty: false as const,
          payload: result.payload,
          computedAt: result.computedAt.toISOString(),
          stale: result.stale,
        };
      },
    }),

    save_conversation_summary: tool({
      description:
        "Persist a summary of the current conversation so a future thread can " +
        "recall it via recall_conversation_summaries. Call this when the user asks " +
        "you to save, remember, or summarize this session, or proactively near the " +
        "end of a substantive conversation so the next thread can pick up where " +
        "this one left off. Write `summary` as a few sentences in third person, " +
        "past tense, capturing what was discussed and where the user's thinking " +
        "ended up. `title` is a short label (under ~8 words) for the thread. The " +
        "saved result includes a `url` to this session on the website — mention it " +
        "(e.g. 'saved, you can revisit it here') so the user can find it later.",
      inputSchema: z.object({
        title: z.string().min(1).describe("Short label for this conversation"),
        summary: z.string().min(1).describe("A few sentences summarizing what was discussed"),
      }),
      execute: async ({ title, summary }) => {
        // Upsert keyed by this thread so the model's save and the
        // background summarizer converge on one row — the conversation is
        // represented once (as its thread), never duplicated. The link
        // points back to the thread, the canonical page for this chat.
        const saved = await saveThreadSummary(userId, threadId, { title, summary });
        return {
          ...saved,
          createdAt: saved.createdAt.toISOString(),
          url: threadUrl(threadId, threadSlug),
        };
      },
    }),

    present_choices: tool({
      description:
        "Offer the user 2-4 concrete next steps as clickable buttons under your reply. " +
        "This is the main way to end a turn: whenever the next move is the user picking " +
        "from a small set of named things (a technique to try, a topic to pick up, what " +
        "to do about what they just described), put those things here instead of listing " +
        "them in prose — a reply that describes three options in text and calls no tool " +
        "is a worse version of this. Labels are short and concrete, phrased as the thing " +
        "that will happen ('Draft a message to Anna', 'Try box breathing', 'Look at last " +
        "week'), and are never repeated in your reply text. Not for open-ended questions, " +
        "and not for a 1-10 mood rating — use request_mood_rating for that. Call it at " +
        "most once, as the last thing in your reply.",
      inputSchema: z.object({
        options: z
          .array(z.string().min(1).max(40))
          .min(2)
          .max(4)
          .describe("2-4 short, concrete option labels (a few words each) for the buttons"),
      }),
      execute: async ({ options }) => ({ options }),
    }),

    request_mood_rating: tool({
      description:
        "Ask how the user is feeling right now by rendering the 1-10 scale as buttons " +
        "(1 = very low/distressed, 5-6 = okay/neutral, 10 = very good). Use this instead " +
        "of typing the question out yourself whenever a check-in fits the moment — the " +
        "user taps a number rather than composing a message, and their answer arrives as " +
        "their next turn, which you then save with checkins_save. `question` is the one " +
        "short line shown above the buttons; keep the rest of your reply free of the same " +
        "question. Call it at most once, as the last thing in your reply, and only when " +
        "you actually want a rating — not as a reflex on every turn.",
      inputSchema: z.object({
        question: z
          .string()
          .min(1)
          .max(120)
          .optional()
          .describe(
            "Optional one-line prompt shown above the buttons, in your own voice (e.g. 'Where are you at right now?'). Defaults to a neutral prompt.",
          ),
      }),
      // Nothing to fetch — the tool exists so the UI can render the scale.
      // Echoing the input back is what puts it in the persisted message parts
      // (and so on the rendered turn) rather than only in the model's context.
      execute: async ({ question }) => ({
        question: question ?? null,
        min: MIN_MOOD_RATING,
        max: MAX_MOOD_RATING,
      }),
    }),

    recall_conversation_summaries: tool({
      description:
        "Fetch summaries of this user's past conversations, most recent first, so " +
        "you can pick up the thread instead of starting cold, e.g. 'We discussed X " +
        "a couple of weeks ago, and your thoughts were focused on Y.' An empty " +
        "result means there's no prior history yet, which is normal for a new " +
        "user — in that case proceed normally without mentioning the check. Each " +
        "entry includes a `url` to that session on the website — link the title to " +
        "it (markdown link) when you refer back to it.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_SUMMARY_LIMIT)
          .optional()
          .describe(
            `Max number of summaries to return, most recent first (default ${DEFAULT_SUMMARY_LIMIT})`,
          ),
      }),
      execute: async ({ limit }) => {
        const summaries = await listConversationSummaries(userId, limit);
        return summaries.map((s) => ({
          ...s,
          createdAt: s.createdAt.toISOString(),
          url: sessionUrlFor(s),
        }));
      },
    }),

    billing_status: tool({
      description:
        "Check the user's current billing tier, credit balance, and subscription renewal date. " +
        "Use when the user asks about their account status, remaining credits, or plan details.",
      inputSchema: z.object({}),
      execute: async () => {
        try {
          const [entitlements, subscription] = await Promise.all([
            getEntitlements(userId),
            getSubscriptionWithTier(userId),
          ]);

          return {
            tierName: subscription?.tier.name ?? "Free",
            hasSubscription: !!subscription,
            creditsBalance: entitlements.creditsBalance,
            tierCredits: subscription?.tier.credits ?? 0,
            periodEnd: entitlements.periodEnd,
            cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
            status: entitlements.status,
            url: siteUrl("/account/billing"),
          };
        } catch (err) {
          console.error("[chat] failed to fetch billing status", err);
          return { error: "Could not fetch billing status right now." };
        }
      },
    }),
  };

  // Session-only (#117). Offering session_complete inside the main thread
  // would let the model "complete" a conversation that has no end state, so
  // the tool simply isn't on the table there.
  if (threadKind !== "session") {
    Object.assign(tools, {
      profile_save: tool({
        description:
          "Record a plain fact about the user that they've just told you: what " +
          "they're called, how old they are, their pronouns, what they do. Call " +
          "it as soon as they say one, in the same turn — these carry into every " +
          "future conversation, so a fact left unsaved is one you'll have to ask " +
          "for twice. Pass only the fields they actually stated; leave the rest " +
          "out rather than guessing, and never infer age, pronouns, or occupation " +
          "from how someone writes or what they talk about. Pass `birthYear` (a " +
          "four-digit year), not an age — if they told you an age, subtract it " +
          "from the current year. This is not intake-only: call it any time one " +
          "of these comes up or is corrected, however long they've been here.",
        inputSchema: z.object({
          name: z
            .string()
            .min(1)
            .max(100)
            .optional()
            .describe("What the user wants to be called"),
          birthYear: z
            .number()
            .int()
            .optional()
            .describe("Four-digit year of birth, e.g. 1991 — never an age"),
          pronouns: z
            .string()
            .max(40)
            .optional()
            .describe("The user's pronouns, in their own words, e.g. 'she/her'"),
          occupation: z
            .string()
            .max(120)
            .optional()
            .describe("What the user does — job, studies, caring, retired, looking"),
        }),
        execute: async (facts) => {
          try {
            await saveProfileFacts(userId, facts);
            return { saved: Object.keys(facts) };
          } catch (err) {
            console.error("[chat] failed to save profile facts", err);
            return { error: "Could not save that just now." };
          }
        },
      }),

      intake_note_save: tool({
        description:
          "Record what the user has told you about one topic of their history, so " +
          "it prefaces every future conversation instead of being re-asked. Topics: " +
          INTAKE_TOPICS.map((t) => `'${t.slug}' (${t.hint})`).join("; ") +
          ". Call it right after they answer — never batch several at the end of " +
          "the conversation, since a visit that stops halfway should still keep " +
          "what was said in it. `content` is a few plain sentences in your own " +
          "words, close to theirs, holding what they actually said and no " +
          "conclusion they didn't draw: no diagnosis, no severity judgment, no " +
          "guess at a cause. Saving a topic again replaces what's there, so when " +
          "they add to something later, pass the fuller picture rather than only " +
          "the new part.",
        inputSchema: z.object({
          topic: z
            .enum(INTAKE_TOPIC_SLUG_VALUES)
            .describe("Which topic this is about"),
          content: z
            .string()
            .min(1)
            .max(MAX_INTAKE_NOTE_LENGTH)
            .describe("A few plain sentences of what the user said about this topic"),
        }),
        execute: async ({ topic, content }) => {
          try {
            await saveIntakeNote(userId, { topic, content, source: "model" });
            const covered = await getCoveredIntakeTopics(userId);
            return {
              saved: topic,
              remaining: remainingIntakeTopics(covered).map((t) => t.slug),
              readyToComplete: isIntakeComplete(covered),
            };
          } catch (err) {
            console.error("[chat] failed to save intake note", err);
            return { error: "Could not save that just now." };
          }
        },
      }),

      ...(intakeOpen
        ? {
            intake_complete: tool({
              description:
                "Mark the getting-to-know-you part as done, once you have a real " +
                "answer saved for each of the topics that matter most — what " +
                "brought them here, their history with it, safety, and what " +
                "they're hoping for. Call it quietly as part of an ordinary reply: " +
                "don't announce it, don't thank them for completing anything, and " +
                "don't mark the moment. Nothing about the conversation changes " +
                "afterwards; it just means you stop working through the topics. " +
                "If a required topic is still empty, this returns an error " +
                "instead — keep talking, and come back to it when it fits.",
              inputSchema: z.object({}),
              execute: async () => {
                try {
                  const covered = await getCoveredIntakeTopics(userId);
                  if (!isIntakeComplete(covered)) {
                    return {
                      error: "Not everything essential has been covered yet.",
                      remaining: remainingIntakeTopics(covered).map((t) => t.slug),
                    };
                  }
                  await completeIntake(userId);
                  return { complete: true };
                } catch (err) {
                  console.error("[chat] failed to complete intake", err);
                  return { error: "Could not do that just now." };
                }
              },
            }),
          }
        : {}),

      exercises_list: tool({
        description:
          "List interactive therapeutic exercises available for a technique or in the catalog " +
          "(e.g. 'thought-record-matrix', 'grounding-54321-board', 'breathing-pacer', 'suds-distress-thermometer').",
        inputSchema: z.object({
          techniqueIdOrSlug: z
            .string()
            .optional()
            .describe("Optional technique ID or slug to filter exercises by"),
        }),
        execute: async ({ techniqueIdOrSlug }) => {
          try {
            const exercises = techniqueIdOrSlug
              ? await listExercisesForTechnique(techniqueIdOrSlug)
              : await listAllExercises();
            return { exercises };
          } catch (err) {
            console.error("[chat] failed to list exercises", err);
            return { error: "Could not list exercises just now." };
          }
        },
      }),

      exercise_present: tool({
        description:
          "Present an interactive exercise widget directly in the chat UI for the user to complete. " +
          "Pass `exerciseSlug` (e.g. 'thought-record-matrix', 'grounding-54321-board', 'breathing-pacer', 'suds-distress-thermometer'), " +
          "optional `instructions` for guidance, and optional `initialData` object to pre-fill state based on current conversation.",
        inputSchema: z.object({
          exerciseSlug: z
            .string()
            .describe("Slug of the exercise to present"),
          instructions: z
            .string()
            .optional()
            .describe("Optional customized guidance or instructions for the user"),
          initialData: z
            .record(z.string(), z.unknown())
            .optional()
            .describe("Optional key-value object to prefill exercise fields from conversation context"),
        }),
        execute: async ({ exerciseSlug, instructions, initialData }) => {
          return {
            exerciseSlug,
            instructions: instructions ?? null,
            initialData: initialData ?? null,
            threadId: threadId ?? null,
          };
        },
      }),

      exercise_save: tool({
        description:
          "Save the user's completed exercise submission data, summary, and distress drop. " +
          "Automatically called when a user completes an interactive exercise card in chat.",
        inputSchema: z.object({
          exerciseSlug: z
            .string()
            .describe("Slug of the exercise completed"),
          data: z
            .record(z.string(), z.unknown())
            .describe("JSON payload containing user input / completed fields"),
          summary: z
            .string()
            .optional()
            .describe("Brief summary of what was completed (e.g. balanced thought or key insight)"),
          distressDrop: z
            .number()
            .optional()
            .describe("Net drop in distress level (e.g., pre-SUDs minus post-SUDs)"),
        }),
        execute: async ({ exerciseSlug, data, summary, distressDrop }) => {
          try {
            const submission = await saveExerciseSubmission({
              userId,
              exerciseSlug,
              threadId: threadId ?? null,
              data: data as unknown as Parameters<typeof saveExerciseSubmission>[0]["data"],
              summary: summary ?? null,
              distressDrop: distressDrop ?? null,
            });
            return {
              saved: true,
              submissionId: submission.id,
              exerciseSlug,
              summary: submission.summary,
              distressDrop: submission.distressDrop,
            };
          } catch (err) {
            console.error("[chat] failed to save exercise submission", err);
            return { error: "Could not save exercise submission just now." };
          }
        },
      }),
    });
    return tools;
  }

  // Session threads are strictly confined (#114/#117): they get ONLY
  // session_complete (to close) and present_choices (for button options).
  // All check-ins, goals, insights, billing, historical summaries, and
  // technique searches are stripped to keep the session single-focused.
  return {
    present_choices: tools.present_choices!,
    exercise_present: tools.exercise_present!,
    exercise_save: tools.exercise_save!,
    session_complete: tool({
      description:
        "Close this practice session once its exercise has run its course — the " +
        "user has worked through the technique and there's nothing left to do in " +
        "here, or they say they're done. Judge that from the technique's own " +
        "instructions (and its completion criteria, if the session brief lists " +
        "any), not from turn count. `outcomeSummary` is the wrap-up the user sees " +
        "and what gets recorded on this session: two or three sentences, in your " +
        "own voice, saying what they worked on and what came out of it — never a " +
        "heading, a list, or a promise about what happens next. Call it once, as " +
        "the last thing in your reply; the UI shows the wrap-up and hands the user " +
        "back to the main thread, so don't also say goodbye in prose. Don't call " +
        "it to pause — a session the user leaves mid-way stays in progress and can " +
        "be picked up again.",
      inputSchema: z.object({
        outcomeSummary: z
          .string()
          .min(1)
          .max(MAX_OUTCOME_SUMMARY_LENGTH)
          .describe(
            "Two or three plain sentences on what the user worked on in this session and what came of it, in your own voice",
          ),
      }),
      execute: async ({ outcomeSummary }) => {
        try {
          const completed = await completeSessionThread(userId, {
            threadId,
            outcomeSummary,
          });
          const url = threadUrl(completed.id, completed.slug);
          // Only on the call that actually closed it (#124) — a second
          // session_complete on an already-completed thread would otherwise
          // drop a duplicate pointer in the main thread.
          if (completed.justCompleted) {
            try {
              await appendSessionCompletionNotice(userId, {
                sessionThreadId: threadId,
                techniqueName: completed.techniqueName,
                outcomeSummary: completed.outcomeSummary,
                url,
              });
            } catch (err) {
              console.error("[chat] failed to notify main thread of session completion", err);
            }
          }
          return {
            techniqueName: completed.techniqueName,
            title: completed.title,
            outcomeSummary: completed.outcomeSummary,
            url,
            mainThreadUrl: mainThreadUrl(),
          };
        } catch (err) {
          console.error("[chat] failed to complete session thread", err);
          return { error: "Could not close this session right now." };
        }
      },
    }),
  };
}

export type ChatTools = ReturnType<typeof buildChatTools>;

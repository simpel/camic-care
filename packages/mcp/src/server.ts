import { INTAKE_TOPICS, INTAKE_TOPIC_SLUGS } from "@repo/ai/chat/intake-topics";
import type { InsightKind } from "@repo/ai/insights/kinds";
import { PERSONA_GROUND_RULES } from "@repo/ai/safety";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { getBillingStatus } from "./billing-status";
import { MAX_MOOD_RATING, MIN_MOOD_RATING, saveMoodCheckin } from "./checkins-save";
import { MAX_CHECKINS_LIST_LIMIT, listCheckins } from "./checkins-list";
import {
  MAX_CHECKIN_TREND_WINDOW_DAYS,
  DEFAULT_CHECKIN_TREND_WINDOW_DAYS,
  getCheckinTrend,
} from "./checkins-trend";
import {
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  listConversationSummaries,
} from "./conversation-summary-list";
import { saveConversationSummary } from "./conversation-summary-save";
import { saveGoal } from "./goals-save";
import { MAX_GOALS_LIST_LIMIT, listGoals } from "./goals-list";
import { deleteGoal } from "./goals-delete";
import { updateGoalStatus } from "./goals-update-status";
import { listExercises } from "./exercises-list";
import { completeIntake } from "./intake-complete";
import { saveIntakeNote } from "./intake-note-save";
import { getInsight } from "./insights-get";
import { saveProfileFacts } from "./profile-save";
import { MAX_REPORTS_LIST_LIMIT, listReports } from "./reports-list";
import { DEFAULT_ANALYSIS_WINDOW_DAYS, analyzeSessions } from "./sessions-analyze";
import { getSession } from "./sessions-get";
import { MAX_SESSIONS_LIST_LIMIT, listSessions } from "./sessions-list";
import { getTechnique } from "./techniques-get";
import { searchTechniques } from "./techniques-search";
import { withCrisisCheck } from "./with-crisis-check";
import { withEventLogging } from "./with-event-logging";

/** The literal tuple z.enum needs, pinned to InsightKind so adding a kind to
 * @repo/ai/insights/kinds without adding it here is a type error. Mirrors
 * the same const in packages/ai/src/chat/tools.ts. */
const INSIGHT_KIND_VALUES = [
  "themes",
  "effectiveness",
  "patterns",
] as const satisfies readonly InsightKind[];

/** The literal tuple z.enum needs for `intake_note_save`'s topic. Kept in
 * step with INTAKE_TOPICS by the assertion below rather than by eye — same
 * pattern as packages/ai/src/chat/tools.ts's own copy. */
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
    "intake topic vocabulary and the MCP tool's enum have drifted — update INTAKE_TOPIC_SLUG_VALUES in server.ts",
  );
}

/** Mirrors the same const in packages/ai/src/chat/tools.ts. */
const MAX_INTAKE_NOTE_LENGTH = 1200;

/**
 * Stateless Streamable HTTP MCP handler.
 *
 * - No `sessionIdGenerator` is configured, so mcp-handler does not keep any
 *   session/transport state between requests — each request is handled
 *   independently, which is required for a serverless/Next.js route handler.
 * - SSE transport is explicitly disabled: only Streamable HTTP is exposed.
 * - The handler itself must stay free of in-memory state. Anything that
 *   needs to persist across calls belongs in @repo/db, not in this package.
 *
 * Persona, non-clinical framing, and crisis-safety behavior: see the comment
 * above `instructions` below, and `with-crisis-check.ts`.
 */
export const mcpHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      "techniques_search",
      {
        title: "Search techniques",
        description:
          "Find therapy techniques by keyword, client situation, category, or school. " +
          "`query` matches semantically against each technique's own example " +
          "phrasings (e.g. 'client keeps replaying a mistake' can match a technique " +
          "whose phrasings read differently). Returns a short list — call " +
          "techniques_get with a slug for the full technique. Each result carries " +
          "`differentiator` (when to pick it over its neighbours), " +
          "`durationMinutes` and `alternatives`, so prefer reading those over taking " +
          "the first result. Each result includes a " +
          "`url` to that technique's page on the website — link the name to it (markdown " +
          "link) when you mention a technique by name.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          query: z
            .string()
            .optional()
            .describe(
              "Keyword or client situation to match, e.g. 'rumination after conflict'",
            ),
          category: z.string().optional().describe("Filter by category name"),
          school: z.string().optional().describe("Filter by school name"),
          maxMinutes: z
            .number()
            .int()
            .positive()
            .optional()
            .describe(
              "Only return techniques that fit in this many minutes. Pass it when the " +
                "client has said how much time they have; don't guess a limit they " +
                "didn't state, since it excludes results.",
            ),
        },
      },
      withEventLogging("techniques_search", async ({ query, category, school, maxMinutes }) => {
        const results = await searchTechniques({ query, category, school, maxMinutes });
        return {
          content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "techniques_get",
      {
        title: "Get technique",
        description:
          "Fetch the full technique record by slug: prompt template, fillable " +
          "variables, indications/contraindications, example phrasings, and the " +
          "facets describing what state and how much time it suits. Call " +
          "techniques_search first to find the slug. Includes a `url` to the " +
          "technique's page on the website — link to it when you name the technique.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          slug: z.string().describe("Technique slug, from techniques_search"),
        },
      },
      withEventLogging(
        "techniques_get",
        async ({ slug }) => {
          const technique = await getTechnique(slug);
          if (!technique) {
            return {
              isError: true,
              content: [
                { type: "text", text: `No technique found for slug "${slug}"` },
              ],
            };
          }
          return {
            content: [
              { type: "text", text: JSON.stringify(technique, null, 2) },
            ],
          };
        },
        ({ slug }) => slug,
      ),
    );

    server.registerTool(
      "exercises_list",
      {
        title: "List interactive exercises",
        description:
          "List interactive therapeutic exercises (e.g. a thought-record matrix, a " +
          "5-4-3-2-1 grounding board, a breathing pacer, a SUDs distress " +
          "thermometer), optionally filtered to one technique. Each result " +
          "includes a `url` to that exercise's own page on the website, where " +
          "the user actually works through it — this connector can't render the " +
          "interactive widget itself, so point them there (markdown link) " +
          "rather than trying to walk them through it in text.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          techniqueIdOrSlug: z
            .string()
            .optional()
            .describe("Optional technique id or slug, from techniques_search, to filter by"),
        },
      },
      withEventLogging("exercises_list", async ({ techniqueIdOrSlug }) => {
        const result = await listExercises(techniqueIdOrSlug);
        return {
          content: [{ type: "text", text: JSON.stringify(result.exercises, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "recall_conversation_summaries",
      {
        title: "Recall past conversation summaries",
        description:
          "Fetch summaries of this user's past conversations, most recent first, so " +
          "you can pick up the thread instead of starting cold, e.g. 'We discussed X " +
          "a couple of weeks ago, and your thoughts were focused on Y.' Call this " +
          "unconditionally as your first action on the very first user turn of every " +
          "new conversation with this connector, before writing any reply — even for a " +
          "bare 'hi', a generic greeting, or a message with no obvious reference to the " +
          "past. Do not wait for the user to bring up prior sessions themselves; this is " +
          "a routine background lookup, not something that needs to look like a database " +
          "query to the user. Skip it only if this conversation has already called it. " +
          "Returns each entry's title, summary, and when it was saved. An empty result " +
          "means there's no prior history yet, which is normal for a new user — in that " +
          "case proceed normally without mentioning the check. Each entry includes a " +
          "`url` to that session on the website — link the title to it (markdown link) " +
          "when you refer back to it.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          limit: z
            .number()
            .int()
            .min(1)
            .max(MAX_SUMMARY_LIMIT)
            .optional()
            .describe(
              `Max number of summaries to return, most recent first (default ${DEFAULT_SUMMARY_LIMIT})`,
            ),
        },
      },
      withEventLogging("recall_conversation_summaries", async ({ limit }) => {
        const result = await listConversationSummaries(limit);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.summaries, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "save_conversation_summary",
      {
        title: "Save conversation summary",
        description:
          "Persist a summary of the current conversation so a future thread can " +
          "recall it via recall_conversation_summaries. Call this when the user asks " +
          "you to save, remember, or summarize this session, or proactively near the " +
          "end of a substantive conversation so the next thread can pick up where " +
          "this one left off. Write `summary` as a few sentences in third person, " +
          "past tense, capturing what was discussed and where the user's thinking " +
          "ended up (e.g. 'Discussed rumination after a conflict with a coworker and " +
          "worked through the mistake-replay technique; by the end the focus had " +
          "shifted toward setting boundaries directly.'). `title` is a short label " +
          "(under ~8 words) for the thread. The saved result includes a `url` to this " +
          "session on the website — mention it (e.g. 'saved, you can revisit it " +
          "[here](url)') so the user can find it later.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: {
          title: z.string().min(1).describe("Short label for this conversation"),
          summary: z
            .string()
            .min(1)
            .describe("A few sentences summarizing what was discussed"),
        },
      },
      withEventLogging(
        "save_conversation_summary",
        withCrisisCheck(
          async ({ title, summary }) => {
            const saved = await saveConversationSummary({ title, summary });
            if (saved === null) {
              return {
                isError: true,
                content: [
                  { type: "text", text: "No authenticated user for this request." },
                ],
              };
            }
            return {
              content: [{ type: "text", text: JSON.stringify(saved, null, 2) }],
            };
          },
          ({ title, summary }) => `${title}\n${summary}`,
        ),
      ),
    );

    server.registerTool(
      "checkins_save",
      {
        title: "Save a mood check-in",
        description:
          "Record how the user is feeling right now as a single 1-10 rating (1 = " +
          "very low/distressed, 5-6 = okay/neutral, 10 = very good), with an optional " +
          "short note in their words. Call this when you've asked something like " +
          "'how are you feeling right now, 1 to 10?' and the user answers, or " +
          "whenever they spontaneously report their current mood — even in a brief " +
          "exchange that won't get a full save_conversation_summary. This is a " +
          "lightweight outcome signal tracked over time (surfaced back via " +
          "sessions_analyze), so prefer capturing it in the moment over batching. " +
          "Only save a rating the user actually gave — don't infer or invent one. " +
          "The saved result includes a `url` to the mood chart on the website, worth " +
          "mentioning occasionally so the user knows their check-ins are visible there. " +
          "Optionally tag 2-3 short contributing factors (sleep, social, work stress, " +
          "physical symptoms) if the user mentions them naturally — never force a " +
          "checklist.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: {
          rating: z
            .number()
            .int()
            .min(MIN_MOOD_RATING)
            .max(MAX_MOOD_RATING)
            .describe(
              "How the user feels right now, 1-10 (1 very low, 5-6 neutral, 10 very good)",
            ),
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
        },
      },
      withEventLogging(
        "checkins_save",
        // `note` is the one free-text field here that's genuinely the
        // user's own words (per the tool description above) — `rating` is a
        // number and `tags` are short reused labels, neither worth running
        // the crisis backstop against.
        withCrisisCheck(async ({ rating, note, tags }) => {
          const saved = await saveMoodCheckin({ rating, note, tags });
          if (saved === null) {
            return {
              isError: true,
              content: [
                { type: "text", text: "No authenticated user for this request." },
              ],
            };
          }
          return {
            content: [{ type: "text", text: JSON.stringify(saved, null, 2) }],
          };
        }, ({ note }) => note),
      ),
    );

    server.registerTool(
      "checkins_trend",
      {
        title: "Mood check-in trend",
        description:
          "How the user's mood has moved over a window: the average rating, the " +
          "direction against the window before it ('up'/'down'/'steady', or 'new' " +
          "when there's nothing to compare against), and a per-day series. Call " +
          "this when the user asks how they've been doing lately, whether things " +
          "are getting better, or wants to see their trend — not for the raw list " +
          "of individual check-ins (that's checkins_list).",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          windowDays: z
            .number()
            .int()
            .min(1)
            .max(MAX_CHECKIN_TREND_WINDOW_DAYS)
            .optional()
            .describe(
              `How many days back to look (default ${DEFAULT_CHECKIN_TREND_WINDOW_DAYS}, max ${MAX_CHECKIN_TREND_WINDOW_DAYS})`,
            ),
        },
      },
      withEventLogging("checkins_trend", async ({ windowDays }) => {
        const result = await getCheckinTrend(windowDays);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "checkins_list",
      {
        title: "List recent mood check-ins",
        description:
          "List the user's most recent mood check-ins, newest first — rating, any " +
          "note they left, and the tags on it. Call this when the user wants to " +
          "look back at specific check-ins ('what did I log last week?', 'show me " +
          "my check-ins'); for the shape of the trend rather than the individual " +
          "entries, use checkins_trend.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          limit: z
            .number()
            .int()
            .min(1)
            .max(MAX_CHECKINS_LIST_LIMIT)
            .optional()
            .describe(
              `Max number of check-ins to return (default 14, max ${MAX_CHECKINS_LIST_LIMIT})`,
            ),
        },
      },
      withEventLogging("checkins_list", async ({ limit }) => {
        const result = await listCheckins(limit);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.checkins, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "goals_save",
      {
        title: "Save a goal",
        description:
          "Persist a goal the user is working toward so it can be tracked over " +
          "time. Call this when the user states a goal in their own words (e.g. " +
          "'I want to get back to running', 'I'm trying to be less reactive with " +
          "my partner'), or reports movement on one they mentioned before — offer " +
          "to save or update it, don't do it silently. Set `status` to how far " +
          "along it is: 'mentioned' (just stated, no visible progress yet — the " +
          "default), 'progressing' (some movement), or 'achieved' (they've reached " +
          "it). Only save a goal the user actually stated — never invent one or " +
          "infer it from tone. The saved result includes a `url` to the goals page " +
          "on the website, worth mentioning so the user knows their goals are " +
          "tracked there.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: {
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
        },
      },
      withEventLogging(
        "goals_save",
        withCrisisCheck(
          async ({ label, status }) => {
            const saved = await saveGoal({ label, status });
            if (saved === null) {
              return {
                isError: true,
                content: [
                  { type: "text", text: "No authenticated user for this request." },
                ],
              };
            }
            return {
              content: [{ type: "text", text: JSON.stringify(saved, null, 2) }],
            };
          },
          ({ label }) => label,
        ),
      ),
    );

    server.registerTool(
      "goals_list",
      {
        title: "List saved goals",
        description:
          "List this user's saved goals, most recent first — label, status " +
          "('mentioned'/'progressing'/'achieved'), and when each was first and " +
          "last mentioned. Call this when the user wants to review what they've " +
          "been working toward, e.g. 'what goals have I set?' or 'how am I doing " +
          "on my goals?'. Each entry includes a `url` to the goals page on the " +
          "website — link to it when you refer back to them.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          limit: z
            .number()
            .int()
            .min(1)
            .max(MAX_GOALS_LIST_LIMIT)
            .optional()
            .describe(
              `Max number of goals to return (default 20, max ${MAX_GOALS_LIST_LIMIT})`,
            ),
        },
      },
      withEventLogging("goals_list", async ({ limit }) => {
        const result = await listGoals(limit);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.goals, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "goals_delete",
      {
        title: "Delete a goal",
        description:
          "Delete a saved goal by id. Call this when the user asks to remove or " +
          "drop a goal they no longer want tracked. Only delete a goal the user " +
          "explicitly asked to remove — confirm which one if there's any " +
          "ambiguity, and use goals_list first if you don't already have its id.",
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
        inputSchema: {
          id: z.string().min(1).describe("The id of the goal to delete"),
        },
      },
      withEventLogging("goals_delete", async ({ id }) => {
        const deleted = await deleteGoal({ id });
        if (deleted === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        if (!deleted) {
          return {
            isError: true,
            content: [{ type: "text", text: "Goal not found." }],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify({ id, deleted: true }, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "goals_update_status",
      {
        title: "Update a goal's status",
        description:
          "Update how far along a saved goal is. Call this when the user reports " +
          "movement on a goal they already saved, or explicitly asks to change " +
          "its status — set 'progressing' for movement, 'achieved' once they've " +
          "reached it, or back to 'mentioned' if it hasn't started. Use " +
          "goals_list first if you don't already have the goal's id.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
        inputSchema: {
          id: z.string().min(1).describe("The id of the goal to update"),
          status: z
            .enum(["mentioned", "progressing", "achieved"])
            .describe("The goal's new status"),
        },
      },
      withEventLogging("goals_update_status", async ({ id, status }) => {
        const result = await updateGoalStatus({ id, status });
        if (result.status === "unauthenticated") {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        if (result.status === "not_found") {
          return {
            isError: true,
            content: [{ type: "text", text: "Goal not found." }],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.goal, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "sessions_list",
      {
        title: "List past sessions",
        description:
          "List this user's sessions across both surfaces — saved Claude " +
          "conversations and in-app technique sessions — most recent first: id, " +
          "title, status ('in_progress'/'completed'), technique (if any), and when " +
          "it was last active (no summary text, to keep this cheap when there are " +
          "many). Call this when the user wants to browse or review their session " +
          "history, e.g. 'what have we talked about?' or 'show me my past sessions'. " +
          "Call sessions_get with an id for the full summary, or sessions_analyze " +
          "for a pattern-level view instead of reading through entries one by one. " +
          "Each entry includes a `url` to that session on the website — link the " +
          "title to it (markdown link) when you refer back to it.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          limit: z
            .number()
            .int()
            .min(1)
            .max(MAX_SESSIONS_LIST_LIMIT)
            .optional()
            .describe(
              `Max number of sessions to return (default 20, max ${MAX_SESSIONS_LIST_LIMIT})`,
            ),
        },
      },
      withEventLogging("sessions_list", async ({ limit }) => {
        const result = await listSessions(limit);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.sessions, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "sessions_get",
      {
        title: "Get session detail",
        description:
          "Fetch the full title and summary of one past session by id, from either " +
          "surface — a saved Claude conversation or an in-app technique session. Call " +
          "sessions_list first to find the id. An in-progress technique session has no " +
          "summary yet — the `status` field says which. Includes a `url` to this " +
          "session on the website — link the title to it when you refer back to it.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          id: z.string().min(1).describe("Session id, from sessions_list"),
        },
      },
      withEventLogging("sessions_get", async ({ id }) => {
        const result = await getSession(id);
        if (result.status === "unauthenticated") {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        if (result.status === "not_found") {
          return {
            isError: true,
            content: [{ type: "text", text: `No session found for id "${id}".` }],
          };
        }
        return {
          content: [
            { type: "text", text: JSON.stringify(result.session, null, 2) },
          ],
        };
      }),
    );

    server.registerTool(
      "sessions_analyze",
      {
        title: "Analyze session patterns",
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
          "over time, not just how much they've been using techniques. Includes a " +
          "`url` to the user's dashboard on the website, worth offering as a place " +
          "to see the fuller picture.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          windowDays: z
            .number()
            .int()
            .min(1)
            .max(365)
            .optional()
            .describe(
              `Size of the analysis window in days (default ${DEFAULT_ANALYSIS_WINDOW_DAYS})`,
            ),
        },
      },
      withEventLogging("sessions_analyze", async ({ windowDays }) => {
        const result = await analyzeSessions(windowDays);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.analysis, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "billing_status",
      {
        title: "Billing status",
        description:
          "Check the user's current tier, credit balance, and subscription " +
          "renewal date. Use when the user asks about their account status, " +
          "remaining credits, or plan details.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {},
      },
      withEventLogging("billing_status", async () => {
        const result = await getBillingStatus();
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "reports_list",
      {
        title: "List progress reports",
        description:
          "List the progress reports already generated and emailed to this user, " +
          "newest period first — cadence, the period each covers, and its subject " +
          "line. Call this when the user asks about their reports or what the last " +
          "one said. **Read-only**: this never generates a report, so if the list " +
          "is empty, say so plainly (their first one arrives on the normal " +
          "schedule) rather than offering to make one now.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          limit: z
            .number()
            .int()
            .min(1)
            .max(MAX_REPORTS_LIST_LIMIT)
            .optional()
            .describe(
              `Max number of reports to return (default 5, max ${MAX_REPORTS_LIST_LIMIT})`,
            ),
        },
      },
      withEventLogging("reports_list", async ({ limit }) => {
        const result = await listReports(limit);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.reports, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "insights_get",
      {
        title: "Get an insight",
        description:
          "Fetch one of the user's computed insights: 'themes' (recurring topics " +
          "and emotional trajectory), 'effectiveness' (which techniques have " +
          "actually moved their mood), or 'patterns' (weekday/time-of-day mood " +
          "patterns, triggers, early warnings). One kind per call — ask for the " +
          "one that answers the question rather than fetching all three. An empty " +
          "result means there isn't enough history yet, which is normal early on; " +
          "say so instead of inventing a pattern. Results are refreshed on a daily " +
          "schedule, not on this call — a `stale` flag means it's showing an older " +
          "snapshot, not that anything is wrong. Includes a `url` to the fuller " +
          "visual dashboard — worth mentioning when you surface a result.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          kind: z
            .enum(INSIGHT_KIND_VALUES)
            .describe("Which insight to fetch: 'themes', 'effectiveness', or 'patterns'"),
        },
      },
      withEventLogging("insights_get", async ({ kind }) => {
        const result = await getInsight(kind);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "profile_save",
      {
        title: "Save a profile fact",
        description:
          "Record a plain fact about the user that they've just told you: what " +
          "they're called, how old they are, their pronouns, what they do. Call " +
          "it as soon as they say one — these carry into every future " +
          "conversation, so a fact left unsaved is one you'll have to ask for " +
          "twice. Pass only the fields they actually stated; leave the rest out " +
          "rather than guessing, and never infer age, pronouns, or occupation " +
          "from how someone writes or what they talk about. Pass `birthYear` (a " +
          "four-digit year), not an age — if they told you an age, subtract it " +
          "from the current year.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: {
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
        },
      },
      withEventLogging("profile_save", async (facts) => {
        const result = await saveProfileFacts(facts);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "intake_note_save",
      {
        title: "Save an intake note",
        description:
          "Record what the user has told you about one topic of their history, so " +
          "it prefaces every future conversation instead of being re-asked. Topics: " +
          INTAKE_TOPICS.map((t) => `'${t.slug}' (${t.hint})`).join("; ") +
          ". `content` is a few plain sentences in your own words, close to " +
          "theirs, holding what they actually said and no conclusion they didn't " +
          "draw: no diagnosis, no severity judgment, no guess at a cause. Saving " +
          "a topic again replaces what's there, so when they add to something " +
          "later, pass the fuller picture rather than only the new part.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: {
          topic: z.enum(INTAKE_TOPIC_SLUG_VALUES).describe("Which topic this is about"),
          content: z
            .string()
            .min(1)
            .max(MAX_INTAKE_NOTE_LENGTH)
            .describe("A few plain sentences of what the user said about this topic"),
        },
      },
      withEventLogging(
        "intake_note_save",
        // `content` is the assistant's own-words record of what the user
        // said, including the 'risk' topic where the intake prompt
        // explicitly asks about self-harm — the single most likely place a
        // crisis disclosure lands in this tool set. Scanned regardless of
        // `topic`, since a disclosure can surface while covering any topic.
        withCrisisCheck(async ({ topic, content }) => {
          const result = await saveIntakeNote(topic, content);
          if (result === null) {
            return {
              isError: true,
              content: [
                { type: "text", text: "No authenticated user for this request." },
              ],
            };
          }
          return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          };
        }, ({ content }) => content),
      ),
    );

    server.registerTool(
      "intake_complete",
      {
        title: "Complete intake",
        description:
          "Mark the getting-to-know-you part as done, once you have a real " +
          "answer saved for each of the topics that matter most — what brought " +
          "them here, their history with it, safety, and what they're hoping " +
          "for. Call it quietly as part of an ordinary reply: don't announce it, " +
          "don't thank them for completing anything. Nothing about the " +
          "conversation changes afterwards; it just means you stop working " +
          "through the topics. If a required topic is still empty, this returns " +
          "`complete: false` with what's left instead — keep talking, and come " +
          "back to it when it fits.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
        inputSchema: {},
      },
      withEventLogging("intake_complete", async () => {
        const result = await completeIntake();
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }),
    );
  },
  {
    // `PERSONA_GROUND_RULES` (@repo/ai/safety, shared with the in-app chat's
    // CHAT_SYSTEM_PROMPT — see packages/ai/src/chat/system-prompt.ts) is the
    // persona + not-a-therapist / crisis-priority / anti-fabrication /
    // scope-redirect ground rules. It used to live only in the in-app
    // prompt, which meant an external MCP client (Claude Desktop, claude.ai,
    // etc.) carried none of that framing even though it's marketed as the
    // same companion — see #184. Splicing it in here is the full extent of
    // what a static `instructions` string CAN do for crisis safety on this
    // surface: it's sent once (at session initialize), so it can tell the
    // connected model to always lead with hotline resources on a
    // disclosure, but — unlike the in-app chat route's per-turn
    // detectCrisisSignal check against the user's raw message — it can't be
    // conditionally swapped in for a specific inbound message, because this
    // server never sees the user's raw conversational turns at all (MCP
    // only transmits the tool calls the connected model chooses to make).
    // The deterministic detectCrisisSignal backstop IS wired in below, but
    // only reaches the tool-argument fields that are genuinely the user's
    // own words (checkins_save's `note`, save_conversation_summary's
    // `title`/`summary`, goals_save's `label`, intake_note_save's `content`
    // — see withCrisisCheck in with-crisis-check.ts and its call sites
    // above). That's a real, narrower backstop, not a full per-message one;
    // this instructions block is the rest of the mitigation for everything
    // else the connected model handles on its own.
    instructions:
      `${PERSONA_GROUND_RULES}\n\n` +
      "This connector gives an assistant persistent memory of this user's past " +
      "therapy-adjacent conversations. Treat recall_conversation_summaries as a " +
      "required first step, not an optional one: call it before your first reply " +
      "in every new conversation, on the very first user turn, regardless of what " +
      "that turn says — a plain 'hi' still warrants the check. Do not ask the user " +
      "for permission to check, and do not narrate the call itself; just make it, " +
      "then respond. If it returns entries, weave the most relevant one in " +
      "naturally (e.g. 'we discussed X a couple of weeks ago...'). If it's empty, " +
      "this is a new user or a fresh topic — proceed normally without mentioning " +
      "it. Call save_conversation_summary " +
      "near the end of a substantive " +
      "conversation, or whenever the user asks you to remember or save this " +
      "session. Many tool results include a `url` field pointing back to the " +
      "corresponding page on the website (a past session, a technique, the mood " +
      "dashboard). When you refer to that item in your reply, surface the url as a " +
      "markdown link on the natural anchor text (the session title, the technique " +
      "name) rather than just naming it or pasting the raw url — that's how the " +
      "user gets back to the site to see more.",
  },
  {
    basePath: "/api",
    disableSse: true,
  },
);

// Re-export so consumers can build a Zod-validated tool schema without
// depending on zod directly if they don't already.
export { z };

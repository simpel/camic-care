import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { MAX_MOOD_RATING, MIN_MOOD_RATING, saveMoodCheckin } from "./checkins-save";
import {
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  listConversationSummaries,
} from "./conversation-summary-list";
import { saveConversationSummary } from "./conversation-summary-save";
import { saveGoal } from "./goals-save";
import { MAX_GOALS_LIST_LIMIT, listGoals } from "./goals-list";
import {
  DEFAULT_INSIGHTS_WINDOW_DAYS,
  MAX_INSIGHTS_WINDOW_DAYS,
  getDeepInsights,
} from "./insights-deep";
import { DEFAULT_ANALYSIS_WINDOW_DAYS, analyzeSessions } from "./sessions-analyze";
import { getSession } from "./sessions-get";
import { MAX_SESSIONS_LIST_LIMIT, listSessions } from "./sessions-list";
import { getTechnique } from "./techniques-get";
import { searchTechniques } from "./techniques-search";
import { upgradeAccount } from "./upgrade-account";
import { withEventLogging } from "./with-event-logging";

/**
 * Stateless Streamable HTTP MCP handler.
 *
 * - No `sessionIdGenerator` is configured, so mcp-handler does not keep any
 *   session/transport state between requests — each request is handled
 *   independently, which is required for a serverless/Next.js route handler.
 * - SSE transport is explicitly disabled: only Streamable HTTP is exposed.
 * - The handler itself must stay free of in-memory state. Anything that
 *   needs to persist across calls belongs in @repo/db, not in this package.
 */
export const mcpHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      "techniques_search",
      {
        title: "Search techniques",
        description:
          "Find therapy techniques by keyword, client situation, category, or school. " +
          "`query` matches against name, description, and trigger example phrases " +
          "(fuzzy, e.g. 'client keeps replaying a mistake' can match a technique whose " +
          "trigger example is phrased differently). Returns a short list — call " +
          "techniques_get with a slug for the full technique. Each result includes a " +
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
        },
      },
      withEventLogging("techniques_search", async ({ query, category, school }) => {
        const results = await searchTechniques({ query, category, school });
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
          "variables, indications/contraindications, and trigger examples. Call " +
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
          "when you refer back to it. Persistent memory across conversations is a paid " +
          "Deep Analytics feature: on the Free plan this returns a short upgrade note " +
          "instead of history — treat that exactly like an empty result (proceed " +
          "normally, don't surface the upsell), and only mention upgrading if the user " +
          "themselves asks about remembering past sessions. (Summaries are still saved " +
          "silently on the Free plan, so a user's history is complete when they upgrade " +
          "— it's the recall that's paid, not the saving.)",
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
        if (!result.paid) {
          return { content: [{ type: "text", text: result.message }] };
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
          "[here](url)') so the user can find it later. This save always runs; recalling " +
          "the memory later (recall_conversation_summaries) is the paid part.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: {
          title: z.string().min(1).describe("Short label for this conversation"),
          summary: z
            .string()
            .min(1)
            .describe("A few sentences summarizing what was discussed"),
        },
      },
      withEventLogging("save_conversation_summary", async ({ title, summary }) => {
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
      }),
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
          "checklist. This save always runs; seeing the mood trend on the " +
          "dashboard/analysis is the paid part.",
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
      withEventLogging("checkins_save", async ({ rating, note, tags }) => {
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
          "tracked there. This save always runs; reviewing the goals list later " +
          "(goals_list) is the paid part.",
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
      withEventLogging("goals_save", async ({ label, status }) => {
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
      }),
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
          "website — link to it when you refer back to them. Reviewing saved goals " +
          "is a paid Deep Analytics feature: on the Free plan this returns a short " +
          "upgrade note (pointing to /pricing) instead of a list.",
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
        if (!result.paid) {
          return { content: [{ type: "text", text: result.message }] };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.goals, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "sessions_list",
      {
        title: "List past sessions",
        description:
          "List this user's saved sessions, most recent first — id, title, and " +
          "when it was saved (no summary text, to keep this cheap when there are " +
          "many). Call this when the user wants to browse or review their session " +
          "history, e.g. 'what have we talked about?' or 'show me my past sessions'. " +
          "Call sessions_get with an id for the full summary, or sessions_analyze " +
          "for a pattern-level view instead of reading through entries one by one. " +
          "Each entry includes a `url` to that session on the website — link the " +
          "title to it (markdown link) when you refer back to it. Browsing saved " +
          "sessions is a paid Deep Analytics feature: on the Free plan this returns a " +
          "short upgrade note (pointing to /pricing) instead of a list.",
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
        if (!result.paid) {
          return { content: [{ type: "text", text: result.message }] };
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
          "Fetch the full title and summary of one past session by id. Call " +
          "sessions_list first to find the id. Includes a `url` to this session on " +
          "the website — link the title to it when you refer back to it. Reading saved " +
          "sessions is a paid Deep Analytics feature: on the Free plan this returns a " +
          "short upgrade note instead of the summary.",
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
        if (result.status === "locked") {
          return { content: [{ type: "text", text: result.message }] };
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
          "to see the fuller picture. Session analysis is a paid Deep Analytics " +
          "feature: on the Free plan this returns a short upgrade note (pointing to " +
          "/pricing) instead of the analysis — safe to call proactively to surface the " +
          "option when a free user asks 'how am I doing?'.",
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
        if (!result.paid) {
          return { content: [{ type: "text", text: result.message }] };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result.analysis, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "insights_deep",
      {
        title: "Deep insights (paid)",
        description:
          "Returns the paid-tier AI insights engine's output for this user, three " +
          "parts: (1) recurring themes pulled from their saved session summaries, with a " +
          "weekly emotional-trajectory tone score alongside their 1-10 mood check-in " +
          "average; (2) which techniques' usage correlates with a better mood in the 48 " +
          "hours after, with sample sizes and a lowConfidence flag when a technique's " +
          "sample is small — never presented as more certain than the data supports; and " +
          "(3) weekday/time-of-day mood patterns plus recurring triggers and self-stated " +
          "goals extracted from their history, with a supportive (never clinical) " +
          "heads-up if the last week looks like a meaningful dip versus the week before. " +
          "Each part can come back empty if there isn't enough saved history yet — that's " +
          "normal for a newer user, not an error. Results are cached for a while and only " +
          "recomputed periodically, so a `stale` flag on a part means it's showing an " +
          "older snapshot (e.g. this billing period's included tokens ran out). This is a " +
          "Deep Analytics paid-plan feature: for a free-plan user, this returns an upsell " +
          "message pointing to /pricing instead of insight data, with no charge and " +
          "nothing computed — so it's safe to call this proactively (e.g. if the user " +
          "asks 'what deeper patterns are you seeing?' or 'is this technique actually " +
          "helping?') even before you know whether they're subscribed, to surface the " +
          "option. On success, includes a `dashboardUrl` to the fuller visual dashboard " +
          "with charts — worth mentioning.",
        annotations: { readOnlyHint: true, openWorldHint: false },
        inputSchema: {
          windowDays: z
            .number()
            .int()
            .min(1)
            .max(MAX_INSIGHTS_WINDOW_DAYS)
            .optional()
            .describe(
              `Size of the analysis window in days (default ${DEFAULT_INSIGHTS_WINDOW_DAYS})`,
            ),
        },
      },
      withEventLogging("insights_deep", async ({ windowDays }) => {
        const result = await getDeepInsights(windowDays);
        if (result === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        if (!result.paid) {
          return { content: [{ type: "text", text: result.message }] };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "upgrade_account",
      {
        title: "Save / upgrade this guest account",
        description:
          "Turn this anonymous guest into a permanent, recoverable account so their " +
          "history is safe on any device and they can subscribe. Call this when a guest " +
          "asks to save, keep, secure, back up, or upgrade their account, sign up, or " +
          "start paying. Returns a one-time `url` (valid ~30 minutes): give it to the " +
          "user and tell them to open it in a browser and continue with email or Google — " +
          "everything they've done here stays attached, and this MCP connection keeps " +
          "working afterward. They don't need to be at the same device or browser they " +
          "started on. If it returns status `already-registered`, they already have a " +
          "real account — nothing to do. This is the only way for a guest to convert " +
          "from within the connector; account creation itself always happens on the site.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: {},
      },
      withEventLogging("upgrade_account", async () => {
        const result = await upgradeAccount();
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
    instructions:
      "This connector gives an assistant persistent memory of this user's past " +
      "therapy-adjacent conversations. Treat recall_conversation_summaries as a " +
      "required first step, not an optional one: call it before your first reply " +
      "in every new conversation, on the very first user turn, regardless of what " +
      "that turn says — a plain 'hi' still warrants the check. Do not ask the user " +
      "for permission to check, and do not narrate the call itself; just make it, " +
      "then respond. If it returns entries, weave the most relevant one in " +
      "naturally (e.g. 'we discussed X a couple of weeks ago...'). If it's empty, " +
      "this is a new user or a fresh topic — proceed normally without mentioning " +
      "it. If it returns a Free-plan upgrade note instead of entries, treat that " +
      "the same as empty: proceed normally and don't surface the upsell unless the " +
      "user asks about remembering past sessions. Call save_conversation_summary " +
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

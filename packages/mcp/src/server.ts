import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { MAX_MOOD_RATING, MIN_MOOD_RATING, saveMoodCheckin } from "./checkins-save";
import {
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  listConversationSummaries,
} from "./conversation-summary-list";
import { saveConversationSummary } from "./conversation-summary-save";
import { DEFAULT_ANALYSIS_WINDOW_DAYS, analyzeSessions } from "./sessions-analyze";
import { getSession } from "./sessions-get";
import { MAX_SESSIONS_LIST_LIMIT, listSessions } from "./sessions-list";
import { getTechnique } from "./techniques-get";
import { searchTechniques } from "./techniques-search";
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
          "techniques_get with a slug for the full technique.",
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
          "techniques_search first to find the slug.",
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
          "case proceed normally without mentioning the check.",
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
        const summaries = await listConversationSummaries(limit);
        if (summaries === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(summaries, null, 2) }],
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
          "(under ~8 words) for the thread.",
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
          "Record how the user is feeling right now as a single 1-5 rating (1 = " +
          "very low/distressed, 3 = okay/neutral, 5 = very good), with an optional " +
          "short note in their words. Call this when you've asked something like " +
          "'how are you feeling right now, 1 to 5?' and the user answers, or " +
          "whenever they spontaneously report their current mood — even in a brief " +
          "exchange that won't get a full save_conversation_summary. This is a " +
          "lightweight outcome signal tracked over time (surfaced back via " +
          "sessions_analyze), so prefer capturing it in the moment over batching. " +
          "Only save a rating the user actually gave — don't infer or invent one.",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: {
          rating: z
            .number()
            .int()
            .min(MIN_MOOD_RATING)
            .max(MAX_MOOD_RATING)
            .describe(
              "How the user feels right now, 1-5 (1 very low, 3 neutral, 5 very good)",
            ),
          note: z
            .string()
            .max(500)
            .optional()
            .describe("Optional short note in the user's own words, if they gave one"),
        },
      },
      withEventLogging("checkins_save", async ({ rating, note }) => {
        const saved = await saveMoodCheckin({ rating, note });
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
      "sessions_list",
      {
        title: "List past sessions",
        description:
          "List this user's saved sessions, most recent first — id, title, and " +
          "when it was saved (no summary text, to keep this cheap when there are " +
          "many). Call this when the user wants to browse or review their session " +
          "history, e.g. 'what have we talked about?' or 'show me my past sessions'. " +
          "Call sessions_get with an id for the full summary, or sessions_analyze " +
          "for a pattern-level view instead of reading through entries one by one.",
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
        const sessions = await listSessions(limit);
        if (sessions === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(sessions, null, 2) }],
        };
      }),
    );

    server.registerTool(
      "sessions_get",
      {
        title: "Get session detail",
        description:
          "Fetch the full title and summary of one past session by id. Call " +
          "sessions_list first to find the id.",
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
          "average mood check-in (1-5, from checkins_save) for the window versus " +
          "the prior one, so you can see whether they're actually feeling better " +
          "over time, not just how much they've been using techniques.",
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
        const analysis = await analyzeSessions(windowDays);
        if (analysis === null) {
          return {
            isError: true,
            content: [
              { type: "text", text: "No authenticated user for this request." },
            ],
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(analysis, null, 2) }],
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
      "it. Call save_conversation_summary near the end of a substantive " +
      "conversation, or whenever the user asks you to remember or save this " +
      "session.",
  },
  {
    basePath: "/api",
    disableSse: true,
  },
);

// Re-export so consumers can build a Zod-validated tool schema without
// depending on zod directly if they don't already.
export { z };

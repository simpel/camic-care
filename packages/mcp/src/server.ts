import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import {
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  listConversationSummaries,
} from "./conversation-summary-list";
import { saveConversationSummary } from "./conversation-summary-save";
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
    // TODO: register real tools here. This is a placeholder to prove the
    // stateless Streamable HTTP wiring works end to end.
    server.registerTool(
      "ping",
      {
        title: "Ping",
        description: "Placeholder tool that always replies with pong.",
        inputSchema: {},
      },
      withEventLogging("ping", async () => {
        return {
          content: [{ type: "text", text: "pong" }],
        };
      }),
    );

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
          "a couple of weeks ago, and your thoughts were focused on Y.' Call this near " +
          "the start of a new conversation, especially before the user has said much, " +
          "or whenever they refer back to something from before. Returns each entry's " +
          "title, summary, and when it was saved. An empty result means there's no " +
          "prior history yet, which is normal for a new user.",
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
  },
  {
    instructions:
      "At the start of a new conversation, before responding substantively, " +
      "call recall_conversation_summaries once to check for relevant prior context. " +
      "If it returns entries, weave the most relevant one in naturally (e.g. 'we " +
      "discussed X a couple of weeks ago...'). If it's empty, this is a new user or " +
      "a fresh topic — proceed normally without mentioning it. Call " +
      "save_conversation_summary near the end of a substantive conversation, or " +
      "whenever the user asks you to remember or save this session.",
  },
  {
    basePath: "/api",
    disableSse: true,
  },
);

// Re-export so consumers can build a Zod-validated tool schema without
// depending on zod directly if they don't already.
export { z };

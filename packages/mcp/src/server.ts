import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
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
  },
  {},
  {
    basePath: "/api",
    disableSse: true,
  },
);

// Re-export so consumers can build a Zod-validated tool schema without
// depending on zod directly if they don't already.
export { z };

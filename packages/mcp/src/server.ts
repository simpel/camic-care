import { createMcpHandler } from "mcp-handler";
import { z } from "zod";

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
      async () => {
        return {
          content: [{ type: "text", text: "pong" }],
        };
      },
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

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerValuesClarificationTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "values-clarification",
    "Guides the user through an ACT-based values clarification session. " +
      "Use when a user feels directionless, disconnected from what matters, or stuck between choices. " +
      "Helps distinguish genuine values from goals and 'should' rules, and identifies one committed action aligned with a core value. " +
      "Ask which area of life to explore (or 'all areas') before calling this tool.",
    {
      lifeArea: z
        .string()
        .describe(
          "The area of life to explore — e.g. 'work', 'relationships', 'health', 'family', 'creativity', or 'all areas'"
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ lifeArea, sessionId }) => {
      const response = await fetch(`${apiBaseUrl}/tools/values-clarification/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { lifeArea, sessionId } }),
      });

      if (!response.ok) {
        return {
          content: [{ type: "text", text: `Error: ${await response.text()}` }],
          isError: true,
        };
      }

      const result = (await response.json()) as {
        success: boolean;
        data: { guide: string } | null;
        error?: string;
      };

      if (!result.success || !result.data) {
        return {
          content: [{ type: "text", text: `Error: ${result.error ?? "Unknown error"}` }],
          isError: true,
        };
      }

      return { content: [{ type: "text", text: result.data.guide }] };
    }
  );
}

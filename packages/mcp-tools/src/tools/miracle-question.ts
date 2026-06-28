import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerMiracleQuestionTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "miracle-question",
    "Guides the user through a Solution-Focused Brief Therapy miracle question session. " +
      "Use when a user is stuck in problem-focus and needs help envisioning a preferred future, finding existing exceptions to the problem, and identifying the next small actionable step. " +
      "Particularly effective when a user feels hopeless or cannot see a way forward. " +
      "Ask what the user is currently struggling with before calling this tool.",
    {
      currentChallenge: z
        .string()
        .describe(
          "What the user is currently struggling with — e.g. 'I feel stuck in my career and don't know how to move forward'"
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ currentChallenge, sessionId }) => {
      const response = await fetch(`${apiBaseUrl}/tools/miracle-question/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { currentChallenge, sessionId } }),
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

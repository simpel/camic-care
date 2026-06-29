import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerEmptyChairTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "empty-chair",
    "Guides the user through a Gestalt empty chair dialogue session. " +
      "Use when a user has unresolved feelings toward another person, a past version of themselves, or an internal part (e.g. an inner critic). " +
      "Helps surface unexpressed emotions and work through unfinished interpersonal or intrapersonal business. " +
      "Ask who or what would sit in the empty chair, and what remains unresolved, before calling this tool.",
    {
      personOrPart: z
        .string()
        .describe(
          "Who or what sits in the empty chair — e.g. 'my father', 'my inner critic', 'my younger self', 'the part of me that is afraid'"
        ),
      situation: z
        .string()
        .describe(
          "What remains unfinished or unresolved — e.g. 'I never told him I was angry about how he left'"
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ personOrPart, situation, sessionId }) => {
      const response = await fetch(`${apiBaseUrl}/tools/empty-chair/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { personOrPart, situation, sessionId } }),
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

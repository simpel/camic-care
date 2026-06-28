import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerGroundingTechniquesTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "grounding-techniques",
    "Guides the user through somatic grounding techniques to reduce anxiety and re-establish present-moment safety. " +
      "Use when a user is feeling anxious, dissociated, overwhelmed, or activated. " +
      "The technique selected adapts to the anxiety level: high activation uses 5-4-3-2-1 sensory grounding; moderate uses breath anchor and orienting; low uses mindful body awareness. " +
      "Ask the user to rate their current anxiety (0–10) before calling this tool.",
    {
      anxietyLevel: z
        .number()
        .min(0)
        .max(10)
        .describe(
          "Current anxiety or activation level on a scale of 0–10, where 0 is completely calm and 10 is peak distress"
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ anxietyLevel, sessionId }) => {
      const response = await fetch(`${apiBaseUrl}/tools/grounding-techniques/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { anxietyLevel, sessionId } }),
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

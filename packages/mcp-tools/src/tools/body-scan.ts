import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerBodyScanTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "body-scan",
    "Guides the user through a mindfulness body scan meditation. " +
      "Use when a user wants to develop present-moment body awareness, reduce stress, prepare for deeper emotional work, or practise non-judgmental attention to physical sensation. " +
      "Available in short (5–8 min), medium (15–20 min), and long (30–40 min) formats. " +
      "Ask the user how much time they have before calling this tool.",
    {
      duration: z
        .enum(["short", "medium", "long"])
        .optional()
        .describe(
          "Preferred duration: 'short' (5–8 min), 'medium' (15–20 min), or 'long' (30–40 min). Defaults to medium."
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ duration, sessionId }) => {
      const response = await fetch(`${apiBaseUrl}/tools/body-scan/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { duration, sessionId } }),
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

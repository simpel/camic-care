import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerFreeAssociationTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "free-association",
    "Guides the user through a psychodynamic free association session — uncensored verbal or written stream of consciousness to surface unconscious material. " +
      "Use when a user wants to explore what lies beneath a recurring feeling, relationship pattern, or sense of being stuck without knowing why. " +
      "Ask the user for a starting word, image, feeling, memory, or dream fragment before calling this tool.",
    {
      startingPoint: z
        .string()
        .describe(
          "A word, image, feeling, memory, or dream fragment to begin associating from — e.g. 'my mother', 'falling', 'not enough'"
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ startingPoint, sessionId }) => {
      const response = await fetch(`${apiBaseUrl}/tools/free-association/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { startingPoint, sessionId } }),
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

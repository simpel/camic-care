import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerExternalizationTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "externalization",
    "Guides the user through a Narrative Therapy externalization session — separating the person from the problem to reduce shame and enable agency. " +
      "Use when a user identifies strongly with a problem ('I am depressed', 'I am an addict') in a way that feels fixed and totalising. " +
      "Helps map the problem's influence on the person, find exceptions where the problem did not win, and begin co-authoring an alternative story. " +
      "Ask what the user calls the problem and how it is currently affecting their life before calling this tool.",
    {
      problemName: z
        .string()
        .describe(
          "What the user calls the problem — e.g. 'anxiety', 'depression', 'the critical voice', 'the anger'"
        ),
      situation: z
        .string()
        .describe(
          "How the problem is currently affecting the user's life — e.g. 'it stops me leaving the house and has been getting worse since my job ended'"
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ problemName, situation, sessionId }) => {
      const response = await fetch(`${apiBaseUrl}/tools/externalization/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { problemName, situation, sessionId } }),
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

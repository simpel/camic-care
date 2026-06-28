import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerRadicalAcceptanceTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "radical-acceptance",
    "Guides the user through a DBT Radical Acceptance session. " +
      "Use when a user is caught in a cycle of fighting against an unchangeable reality — a loss, a past event, a limitation, or an outcome they cannot control. " +
      "Helps distinguish acceptance from approval and teaches the 'turning the mind' practice and body-based acceptance. " +
      "Ask what reality the user is struggling to accept, and optionally how strongly they are resisting it (0–10), before calling this tool.",
    {
      situation: z
        .string()
        .describe(
          "The reality the user is struggling to accept — e.g. 'my relationship ended and I can't change it'"
        ),
      resistanceLevel: z
        .number()
        .min(0)
        .max(10)
        .optional()
        .describe("How strongly the user is resisting acceptance, on a scale of 0–10"),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ situation, resistanceLevel, sessionId }) => {
      const response = await fetch(`${apiBaseUrl}/tools/radical-acceptance/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { situation, resistanceLevel, sessionId } }),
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

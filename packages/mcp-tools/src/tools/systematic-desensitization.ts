import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerSystematicDesensitizationTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "systematic-desensitization",
    "Guides the user through a Behavioural Therapy systematic desensitisation session for anxiety and phobias. " +
      "Use when a user has a specific fear or anxiety trigger they want to reduce through graduated exposure paired with relaxation. " +
      "Builds a 10-step anxiety hierarchy and teaches Progressive Muscle Relaxation as the anchor. " +
      "Ask what triggers the anxiety and the current anxiety level (0–10) before calling this tool.",
    {
      fearTarget: z
        .string()
        .describe(
          "What triggers the anxiety — e.g. 'spiders', 'social situations', 'flying', 'being evaluated at work'"
        ),
      currentAnxietyLevel: z
        .number()
        .min(0)
        .max(10)
        .optional()
        .describe("Current anxiety level when thinking about the fear target (0–10)"),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ fearTarget, currentAnxietyLevel, sessionId }) => {
      const response = await fetch(
        `${apiBaseUrl}/tools/systematic-desensitization/invoke`,
        {
          method: "POST",
          headers: buildHeaders(identity),
          body: JSON.stringify({ args: { fearTarget, currentAnxietyLevel, sessionId } }),
        }
      );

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

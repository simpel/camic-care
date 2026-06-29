import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerBehavioralActivationTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "behavioral-activation",
    "Guides the user through a Behavioural Activation session based on CBT principles. " +
      "Use when a user describes low mood, withdrawal, loss of interest, or reduced activity — especially in the context of depression. " +
      "The tool explains the mood–behaviour cycle and leads the user to schedule one concrete activity from a structured menu of pleasure, achievement, social, physical, and meaningful categories. " +
      "Ask the user how they are feeling and what they have been doing lately before calling this tool.",
    {
      currentMood: z
        .string()
        .describe(
          "How the user is feeling right now — e.g. 'flat and unmotivated, haven't left the house in days'"
        ),
      recentActivities: z
        .string()
        .optional()
        .describe(
          "What the user has been doing lately — e.g. 'mostly lying in bed, scrolling my phone'"
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ currentMood, recentActivities, sessionId }) => {
      const response = await fetch(
        `${apiBaseUrl}/tools/behavioral-activation/invoke`,
        {
          method: "POST",
          headers: buildHeaders(identity),
          body: JSON.stringify({ args: { currentMood, recentActivities, sessionId } }),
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

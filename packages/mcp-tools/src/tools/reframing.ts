import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerReframingTool(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): void {
  server.tool(
    "reframing",
    "Guides the user through a structured cognitive reframing session based on CBT (Cognitive Behavioral Therapy) principles. " +
      "Use this tool when a user describes a negative, distressing, or unhelpful automatic thought they are having about a situation, " +
      "wants to challenge their thinking patterns, or wants to explore alternative perspectives. " +
      "The tool returns a complete therapeutic worksheet covering: validation of emotions, identification of potential cognitive distortions " +
      "(such as all-or-nothing thinking, catastrophizing, mind reading, and personalization), guided evidence examination (for and against the thought), " +
      "multiple reframing lenses (meaning, context, outcome, time, decatastrophizing), and prompts to build a balanced alternative thought. " +
      "Ask the user for their situation and automatic thought before calling this tool. Optionally ask about their emotions and intensity.",
    {
      situation: z
        .string()
        .describe(
          "Description of the situation or event that triggered the distressing thought"
        ),
      automaticThought: z
        .string()
        .describe(
          "The automatic negative or distressing thought the user is having about the situation"
        ),
      emotions: z
        .string()
        .optional()
        .describe(
          "The emotion(s) the user is feeling and optionally their intensity, e.g. 'anxious 80%, sad 60%'"
        ),
    },
    async ({ situation, automaticThought, emotions }) => {
      const response = await fetch(`${apiBaseUrl}/tools/reframing/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { situation, automaticThought, emotions } }),
      });

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Error starting reframing session: ${await response.text()}`,
            },
          ],
          isError: true,
        };
      }

      const result = (await response.json()) as {
        success: boolean;
        data: { guide: string; detectedDistortions: string[] } | null;
        error?: string;
      };

      if (!result.success || !result.data) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${result.error ?? "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [{ type: "text", text: result.data.guide }],
      };
    }
  );
}

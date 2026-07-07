import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, buildAuthRequiredMessage, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerLogOutcomeTool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    "log-outcome",
    "Records how a therapeutic tool session went — a rating (1–5) and an optional mood score (1–10). " +
      "Call this immediately after a therapeutic tool completes, before the user moves on. " +
      "Ask the user: 'How helpful was that on a scale of 1–5?' and optionally 'How are you feeling now, 1–10?' " +
      "This data improves future tool recommendations for this user over time.",
    {
      toolId: z
        .string()
        .describe("ID of the tool that just completed — e.g. 'reframing', 'body-scan'"),
      rating: z
        .number()
        .min(1)
        .max(5)
        .describe("How helpful the session was (1 = not helpful, 5 = very helpful)"),
      moodAfter: z
        .number()
        .min(1)
        .max(10)
        .optional()
        .describe("How the user feels now on a 1–10 scale (optional)"),
    },
    async ({ toolId, rating, moodAfter }) => {
      const response = await apiFetch(`/tools/${toolId}/outcome`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ rating, moodAfter }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            content: [{ type: "text", text: buildAuthRequiredMessage("Log Outcome", identity?.webBaseUrl) }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: `Failed to save outcome.` }],
          isError: true,
        };
      }

      const stars = "★".repeat(rating) + "☆".repeat(5 - rating);
      const moodLine = moodAfter !== undefined ? ` Mood: ${moodAfter}/10.` : "";
      return {
        content: [{ type: "text", text: `Outcome saved. ${stars}${moodLine} This will improve future recommendations.` }],
      };
    }
  );
}

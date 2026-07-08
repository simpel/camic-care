import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, buildAuthRequiredMessage, withDeliveryGuidance, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerProgressCheckInTool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    "progress-check-in",
    withDeliveryGuidance(
      "Reviews the current session's therapeutic journey and provides a structured progress assessment. " +
        "Reads anonymised session metadata (which tools were used, in what order) from the session store, combines it with in-memory mood and reflection inputs, and returns a summary with a recommended next step. " +
        "Call this periodically during a session or when a user asks how they are doing, whether to continue, or what to try next. " +
        "Requires the same sessionId that was passed to other tools in this session."
    ),
    {
      sessionId: z
        .string()
        .describe(
          "The anonymous session ID used when invoking other tools in this session. Required to retrieve session history."
        ),
      currentMood: z
        .string()
        .describe(
          "How the user is feeling right now — e.g. 'calmer than before, still uncertain'. Used in-memory only, never stored."
        ),
      whatWorked: z
        .string()
        .optional()
        .describe(
          "What the user found helpful so far in the session. Used in-memory only, never stored."
        ),
      stillStrugglingWith: z
        .string()
        .optional()
        .describe(
          "What remains difficult or unresolved. Used to inform the next-step recommendation. Used in-memory only, never stored."
        ),
    },
    async ({ sessionId, currentMood, whatWorked, stillStrugglingWith }) => {
      const response = await apiFetch('/tools/progress-check-in/invoke', {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({
          args: { sessionId, currentMood, whatWorked, stillStrugglingWith },
        }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            content: [{ type: "text", text: buildAuthRequiredMessage("Progress Check-in", identity?.webBaseUrl) }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: `Error: ${await response.text()}` }],
          isError: true,
        };
      }

      const result = (await response.json()) as {
        success: boolean;
        data: {
          sessionSummary: {
            toolsUsed: string[];
            schoolsCovered: string[];
            totalInvocations: number;
          };
          progressAssessment: string;
          checkInId: number | null;
        } | null;
        error?: string;
      };

      if (!result.success || !result.data) {
        return {
          content: [{ type: "text", text: `Error: ${result.error ?? "Unknown error"}` }],
          isError: true,
        };
      }

      return {
        content: [{ type: "text", text: result.data.progressAssessment }],
      };
    }
  );
}

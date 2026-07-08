import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { progressCheckInContract } from "@therapy/shared";
import { buildHeaders, buildAuthRequiredMessage, withDeliveryGuidance, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerProgressCheckInTool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    progressCheckInContract.id,
    withDeliveryGuidance(progressCheckInContract.description),
    progressCheckInContract.schema.shape,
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
            content: [{ type: "text", text: buildAuthRequiredMessage(progressCheckInContract.name, identity?.webBaseUrl) }],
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

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { therapyOrchestratorContract } from "@therapy/shared";
import { buildHeaders, buildAuthRequiredMessage, withDeliveryGuidance, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerTherapyOrchestratorTool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    therapyOrchestratorContract.id,
    withDeliveryGuidance(therapyOrchestratorContract.description),
    therapyOrchestratorContract.schema.shape,
    async ({ presentingProblem, toolsAlreadyUsed, sessionId }) => {
      const response = await apiFetch('/tools/therapy-orchestrator/invoke', {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { presentingProblem, toolsAlreadyUsed, sessionId } }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            content: [{ type: "text", text: buildAuthRequiredMessage(therapyOrchestratorContract.name, identity?.webBaseUrl) }],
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
          topicTag: string;
          recommendation: { toolId: string; name: string; school: string; reason: string } | null;
          alternative: { toolId: string; name: string; school: string; reason: string } | null;
          compatibilityWarnings: string[];
          suggestedFlow: string;
        } | null;
        error?: string;
      };

      if (!result.success || !result.data) {
        return {
          content: [{ type: "text", text: `Error: ${result.error ?? "Unknown error"}` }],
          isError: true,
        };
      }

      const { recommendation, alternative, compatibilityWarnings, suggestedFlow } = result.data;
      const isAnonymous = !identity?.accessToken;

      const lines: string[] = [];

      if (recommendation) {
        lines.push(`## Recommended: ${recommendation.name} (${recommendation.school})`);
        lines.push(recommendation.reason);
        lines.push("");
      }

      if (alternative) {
        lines.push(`## Alternative: ${alternative.name} (${alternative.school})`);
        lines.push(alternative.reason);
        lines.push("");
      }

      lines.push(`## Suggested Flow`);
      lines.push(suggestedFlow);

      if (compatibilityWarnings.length > 0) {
        lines.push("");
        lines.push(`## Compatibility Notes`);
        for (const warning of compatibilityWarnings) {
          lines.push(`- ${warning}`);
        }
      }

      if (isAnonymous && recommendation) {
        const loginUrl = `${identity?.webBaseUrl ?? "https://therapy.joelsanden.se"}/connect`;
        lines.push("");
        lines.push(`---`);
        lines.push(`**To use ${recommendation.name}**, you need to sign in first.`);
        lines.push(`👉 [Sign in to Therapy MCP](${loginUrl})`);
        lines.push(`Once signed in, your progress is tracked — future recommendations will improve based on what's worked for you.`);
      }

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}

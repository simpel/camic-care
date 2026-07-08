import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, buildAuthRequiredMessage, withDeliveryGuidance, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerTherapyOrchestratorTool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    "therapy-orchestrator",
    withDeliveryGuidance(
      "Analyses the user's presenting problem and recommends the most suitable therapeutic method from the available toolkit. " +
        "Also checks compatibility with any tools already used in the session to avoid mixing theoretically incompatible approaches. " +
        "Call this at the start of a session when a user first describes what they're struggling with, or when deciding what method to try next. " +
        "Do not call if you already know which tool to use — this is a routing tool, not a therapy tool itself. " +
        "If the user asks what data is stored or about privacy, use the 'privacy-policy' tool."
    ),
    {
      presentingProblem: z
        .string()
        .describe(
          "The user's presenting problem in their own words — e.g. 'I keep spiralling into negative thoughts about my job performance'"
        ),
      toolsAlreadyUsed: z
        .array(z.string())
        .optional()
        .describe(
          "IDs of tools already used in this session — e.g. ['reframing', 'body-scan']. Used to check compatibility before recommending the next step."
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking"),
    },
    async ({ presentingProblem, toolsAlreadyUsed, sessionId }) => {
      const response = await apiFetch('/tools/therapy-orchestrator/invoke', {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { presentingProblem, toolsAlreadyUsed, sessionId } }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            content: [{ type: "text", text: buildAuthRequiredMessage("Therapy Orchestrator", identity?.webBaseUrl) }],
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

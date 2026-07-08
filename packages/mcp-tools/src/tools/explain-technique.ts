import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, buildAuthRequiredMessage, withDeliveryGuidance, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerExplainTechniqueTool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    "explain-technique",
    withDeliveryGuidance(
      "Explains a therapy technique in detail — what it is, how it works, when to use it, and what to expect. " +
        "Use this tool when: the user asks what a method or technique is, the user wants to understand a technique before trying it, " +
        "the user asks 'should I try X?' and needs context first, or the user wants to know which techniques exist."
    ),
    {
      techniqueId: z
        .string()
        .describe(
          "Kebab-case identifier of the technique, e.g. 'reframing', 'body-scan', 'miracle-question'"
        ),
      sessionId: z
        .string()
        .optional()
        .describe("Optional session ID for continuity across tool calls"),
    },
    async ({ techniqueId, sessionId }) => {
      const response = await apiFetch('/tools/explain-technique/invoke', {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { techniqueId, sessionId } }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            content: [{ type: "text", text: buildAuthRequiredMessage("Explain Technique", identity?.webBaseUrl) }],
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
        data: { explanation: string } | null;
        error?: string;
      };

      if (!result.success || !result.data) {
        return {
          content: [{ type: "text", text: `Error: ${result.error ?? "Unknown error"}` }],
          isError: true,
        };
      }

      return { content: [{ type: "text", text: result.data.explanation }] };
    }
  );
}

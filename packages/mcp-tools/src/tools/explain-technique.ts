import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { explainTechniqueContract } from "@therapy/shared";
import { buildHeaders, buildAuthRequiredMessage, withDeliveryGuidance, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerExplainTechniqueTool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    explainTechniqueContract.id,
    withDeliveryGuidance(explainTechniqueContract.description),
    explainTechniqueContract.schema.shape,
    async ({ techniqueId, sessionId }) => {
      const response = await apiFetch('/tools/explain-technique/invoke', {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { techniqueId, sessionId } }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            content: [{ type: "text", text: buildAuthRequiredMessage(explainTechniqueContract.name, identity?.webBaseUrl) }],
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

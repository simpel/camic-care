import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, buildAuthRequiredMessage, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerWhoAmITool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    "who-am-i",
    "Returns the currently authenticated user's name, email, and role. " +
      "Call this when the user wants to know who they are signed in as, or to verify their account details.",
    {},
    async () => {
      const response = await apiFetch("/api/me/identity", {
        headers: buildHeaders(identity),
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            content: [{ type: "text", text: buildAuthRequiredMessage("Who Am I", identity?.webBaseUrl) }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: `Error: ${await response.text()}` }],
          isError: true,
        };
      }

      const data = (await response.json()) as { name: string; email: string; role: string };

      const text = [
        `**Name:** ${data.name}`,
        `**Email:** ${data.email}`,
        `**Role:** ${data.role}`,
      ].join("\n");

      return { content: [{ type: "text", text }] };
    }
  );
}

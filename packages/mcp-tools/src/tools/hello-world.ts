import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

export function registerHelloWorldTool(server: McpServer, apiBaseUrl: string, identity?: IdentityOptions): void {
  server.tool(
    "hello-world",
    "A simple hello world tool that greets the provided name.",
    {
      name: z.string().describe("The name to greet"),
    },
    async ({ name }) => {
      const response = await fetch(`${apiBaseUrl}/tools/hello-world/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args: { name } }),
      });

      if (!response.ok) {
        return {
          content: [{ type: "text", text: `Error: ${await response.text()}` }],
          isError: true,
        };
      }

      const result = (await response.json()) as {
        data: { message: string };
        success: boolean;
      };

      return {
        content: [{ type: "text", text: result.data.message }],
      };
    }
  );
}

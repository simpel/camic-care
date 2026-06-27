import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const API_BASE = process.env["API_BASE_URL"] ?? "http://localhost:3001";

export function registerHelloWorldTool(server: McpServer): void {
  server.tool(
    "hello-world",
    "A simple hello world tool that greets the provided name.",
    {
      name: z.string().describe("The name to greet"),
    },
    async ({ name }) => {
      const response = await fetch(`${API_BASE}/tools/hello-world/invoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ args: { name } }),
      });

      if (!response.ok) {
        const text = await response.text();
        return {
          content: [{ type: "text", text: `Error: ${text}` }],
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

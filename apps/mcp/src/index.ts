import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerAllTools } from "@therapy/mcp-tools";

const API_BASE = process.env["API_BASE_URL"] ?? "http://localhost:3001";

async function main() {
  const server = new McpServer({ name: "therapy-mcp", version: "0.0.1" });
  await registerAllTools(server, API_BASE, { accessToken: process.env["THERAPY_ACCESS_TOKEN"] });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Therapy MCP server running on stdio");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});

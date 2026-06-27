import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerHelloWorldTool } from "./tools/hello-world.js";

export function registerAllTools(server: McpServer, apiBaseUrl: string): void {
  registerHelloWorldTool(server, apiBaseUrl);
}

export { registerHelloWorldTool };

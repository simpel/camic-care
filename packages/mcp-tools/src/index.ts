import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerHelloWorldTool } from "./tools/hello-world.js";
import { registerReframingTool } from "./tools/reframing.js";

export function registerAllTools(server: McpServer, apiBaseUrl: string): void {
  registerHelloWorldTool(server, apiBaseUrl);
  registerReframingTool(server, apiBaseUrl);
}

export { registerHelloWorldTool, registerReframingTool };

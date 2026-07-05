import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTherapyOrchestratorTool } from "./tools/therapy-orchestrator.js";
import { registerProgressCheckInTool } from "./tools/progress-check-in.js";
import { registerExplainTechniqueTool } from "./tools/explain-technique.js";
import { registerDbMethodTool } from "./tools/db-method.js";
import { registerListToolsTool } from "./tools/list-tools.js";
import { registerGetToolTool } from "./tools/get-tool.js";
import { registerListSchoolsTool } from "./tools/list-schools.js";
import { registerGetSchoolTool } from "./tools/get-school.js";
import type { IdentityOptions } from "./client.js";

export { type IdentityOptions } from "./client.js";

// IDs handled by TypeScript — exclude from dynamic DB registration
const STATIC_TOOL_IDS = new Set([
  "therapy-orchestrator", "progress-check-in", "explain-technique",
]);

export async function registerAllTools(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): Promise<void> {
  registerListSchoolsTool(server, apiBaseUrl);
  registerGetSchoolTool(server, apiBaseUrl);
  registerListToolsTool(server, apiBaseUrl);
  registerGetToolTool(server, apiBaseUrl);
  registerTherapyOrchestratorTool(server, apiBaseUrl, identity);
  registerProgressCheckInTool(server, apiBaseUrl, identity);
  registerExplainTechniqueTool(server, apiBaseUrl, identity);

  // Dynamically register DB-driven tools that have prompt templates
  try {
    const res = await fetch(`${apiBaseUrl}/tools`);
    if (res.ok) {
      const { tools } = (await res.json()) as { tools: Array<{
        id: string; name: string; prompt?: string | null;
        mcpDescription?: string | null; enabled?: number;
        parameters?: Array<{ name: string; label: string; type: string;
          description: string | null; required: number; placeholder: string | null }>;
      }> };
      for (const tool of tools) {
        if (!tool.prompt || tool.enabled === 0) continue;
        if (STATIC_TOOL_IDS.has(tool.id)) continue;
        registerDbMethodTool(server, apiBaseUrl, identity, tool);
      }
    }
  } catch {
    // API unavailable at registration time — DB tools will not be exposed
  }
}

export {
  registerTherapyOrchestratorTool,
  registerProgressCheckInTool,
  registerExplainTechniqueTool,
  registerListToolsTool,
  registerGetToolTool,
  registerListSchoolsTool,
  registerGetSchoolTool,
};

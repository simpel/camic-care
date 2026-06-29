import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerHelloWorldTool } from "./tools/hello-world.js";
import { registerReframingTool } from "./tools/reframing.js";
import { registerBehavioralActivationTool } from "./tools/behavioral-activation.js";
import { registerFreeAssociationTool } from "./tools/free-association.js";
import { registerEmptyChairTool } from "./tools/empty-chair.js";
import { registerValuesClarificationTool } from "./tools/values-clarification.js";
import { registerRadicalAcceptanceTool } from "./tools/radical-acceptance.js";
import { registerSystematicDesensitizationTool } from "./tools/systematic-desensitization.js";
import { registerBodyScanTool } from "./tools/body-scan.js";
import { registerGroundingTechniquesTool } from "./tools/grounding-techniques.js";
import { registerExternalizationTool } from "./tools/externalization.js";
import { registerMiracleQuestionTool } from "./tools/miracle-question.js";
import { registerTherapyOrchestratorTool } from "./tools/therapy-orchestrator.js";
import { registerProgressCheckInTool } from "./tools/progress-check-in.js";
import { registerExplainTechniqueTool } from "./tools/explain-technique.js";
import { registerDbMethodTool } from "./tools/db-method.js";
import type { IdentityOptions } from "./client.js";

export { type IdentityOptions } from "./client.js";

// IDs registered as TypeScript tools — exclude from dynamic DB registration
const STATIC_TOOL_IDS = new Set([
  "hello-world", "therapy-orchestrator", "progress-check-in", "reframing",
  "behavioral-activation", "free-association", "empty-chair", "values-clarification",
  "radical-acceptance", "systematic-desensitization", "body-scan",
  "grounding-techniques", "externalization", "miracle-question", "explain-technique",
]);

export async function registerAllTools(
  server: McpServer,
  apiBaseUrl: string,
  identity?: IdentityOptions
): Promise<void> {
  registerHelloWorldTool(server, apiBaseUrl, identity);
  registerTherapyOrchestratorTool(server, apiBaseUrl, identity);
  registerProgressCheckInTool(server, apiBaseUrl, identity);
  registerReframingTool(server, apiBaseUrl, identity);
  registerBehavioralActivationTool(server, apiBaseUrl, identity);
  registerFreeAssociationTool(server, apiBaseUrl, identity);
  registerEmptyChairTool(server, apiBaseUrl, identity);
  registerValuesClarificationTool(server, apiBaseUrl, identity);
  registerRadicalAcceptanceTool(server, apiBaseUrl, identity);
  registerSystematicDesensitizationTool(server, apiBaseUrl, identity);
  registerBodyScanTool(server, apiBaseUrl, identity);
  registerGroundingTechniquesTool(server, apiBaseUrl, identity);
  registerExternalizationTool(server, apiBaseUrl, identity);
  registerMiracleQuestionTool(server, apiBaseUrl, identity);
  registerExplainTechniqueTool(server, apiBaseUrl, identity);

  // Dynamically register DB-driven methods that have guide templates
  try {
    const res = await fetch(`${apiBaseUrl}/methods`);
    if (res.ok) {
      const { methods } = (await res.json()) as { methods: Array<{
        id: string; name: string; guide?: string | null;
        mcpDescription?: string | null; enabled?: number;
        parameters?: Array<{ name: string; label: string; type: string;
          description: string | null; required: number; placeholder: string | null }>;
      }> };
      for (const method of methods) {
        if (!method.guide || method.enabled === 0) continue;
        if (STATIC_TOOL_IDS.has(method.id)) continue;
        registerDbMethodTool(server, apiBaseUrl, identity, method);
      }
    }
  } catch {
    // API unavailable at registration time — DB tools will not be exposed
  }
}

export {
  registerHelloWorldTool,
  registerReframingTool,
  registerBehavioralActivationTool,
  registerFreeAssociationTool,
  registerEmptyChairTool,
  registerValuesClarificationTool,
  registerRadicalAcceptanceTool,
  registerSystematicDesensitizationTool,
  registerBodyScanTool,
  registerGroundingTechniquesTool,
  registerExternalizationTool,
  registerMiracleQuestionTool,
  registerTherapyOrchestratorTool,
  registerProgressCheckInTool,
  registerExplainTechniqueTool,
};

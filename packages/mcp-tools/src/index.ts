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
import type { IdentityOptions } from "./client.js";

export { type IdentityOptions } from "./client.js";

export function registerAllTools(server: McpServer, apiBaseUrl: string, identity?: IdentityOptions): void {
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

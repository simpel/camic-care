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

export function registerAllTools(server: McpServer, apiBaseUrl: string): void {
  registerHelloWorldTool(server, apiBaseUrl);
  registerTherapyOrchestratorTool(server, apiBaseUrl);
  registerProgressCheckInTool(server, apiBaseUrl);
  registerReframingTool(server, apiBaseUrl);
  registerBehavioralActivationTool(server, apiBaseUrl);
  registerFreeAssociationTool(server, apiBaseUrl);
  registerEmptyChairTool(server, apiBaseUrl);
  registerValuesClarificationTool(server, apiBaseUrl);
  registerRadicalAcceptanceTool(server, apiBaseUrl);
  registerSystematicDesensitizationTool(server, apiBaseUrl);
  registerBodyScanTool(server, apiBaseUrl);
  registerGroundingTechniquesTool(server, apiBaseUrl);
  registerExternalizationTool(server, apiBaseUrl);
  registerMiracleQuestionTool(server, apiBaseUrl);
  registerExplainTechniqueTool(server, apiBaseUrl);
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

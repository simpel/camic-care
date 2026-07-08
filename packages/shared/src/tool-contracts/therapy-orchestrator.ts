import { z } from "zod";

/**
 * Single source of truth for the therapy-orchestrator tool contract.
 * Imported by the MCP wrapper (packages/mcp-tools) for `server.tool` registration
 * and by the API handler (apps/api) to validate `request.args`.
 */
export const therapyOrchestratorContract = {
  id: "therapy-orchestrator",
  name: "Therapy Orchestrator",
  description:
    "Analyses the user's presenting problem and recommends the most suitable therapeutic method from the available toolkit. " +
    "Also checks compatibility with any tools already used in the session to avoid mixing theoretically incompatible approaches. " +
    "Call this at the start of a session when a user first describes what they're struggling with, or when deciding what method to try next. " +
    "Do not call if you already know which tool to use — this is a routing tool, not a therapy tool itself. " +
    "If the user asks what data is stored or about privacy, use the 'privacy-policy' tool.",
  schema: z.object({
    presentingProblem: z
      .string()
      .describe(
        "The user's presenting problem in their own words — e.g. 'I keep spiralling into negative thoughts about my job performance'"
      ),
    toolsAlreadyUsed: z
      .array(z.string())
      .optional()
      .describe(
        "IDs of tools already used in this session — e.g. ['reframing', 'body-scan']. Used to check compatibility before recommending the next step."
      ),
    sessionId: z
      .string()
      .optional()
      .describe("Optional anonymous session ID for progress tracking"),
  }),
} as const;

export type TherapyOrchestratorArgs = z.infer<typeof therapyOrchestratorContract.schema>;

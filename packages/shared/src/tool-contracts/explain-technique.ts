import { z } from "zod";

/**
 * Single source of truth for the explain-technique tool contract.
 * Imported by the MCP wrapper (packages/mcp-tools) for `server.tool` registration
 * and by the API handler (apps/api) to validate `request.args`.
 */
export const explainTechniqueContract = {
  id: "explain-technique",
  name: "Explain Technique",
  description:
    "Explains a therapy technique in detail — what it is, how it works, when to use it, and what to expect. " +
    "Use this tool when: the user asks what a method or technique is, the user wants to understand a technique before trying it, " +
    "the user asks 'should I try X?' and needs context first, or the user wants to know which techniques exist.",
  schema: z.object({
    techniqueId: z
      .string()
      .describe(
        "Kebab-case identifier of the technique, e.g. 'reframing', 'body-scan', 'miracle-question'"
      ),
    sessionId: z
      .string()
      .optional()
      .describe("Optional session ID for continuity across tool calls"),
  }),
} as const;

export type ExplainTechniqueArgs = z.infer<typeof explainTechniqueContract.schema>;

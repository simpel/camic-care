import { z } from "zod";

/**
 * Single source of truth for the progress-check-in tool contract.
 * Imported by the MCP wrapper (packages/mcp-tools) for `server.tool` registration
 * and by the API handler (apps/api) to validate `request.args`.
 */
export const progressCheckInContract = {
  id: "progress-check-in",
  name: "Progress Check-in",
  description:
    "Reviews the current session's therapeutic journey and provides a structured progress assessment. " +
    "Reads anonymised session metadata (which tools were used, in what order) from the session store, combines it with in-memory mood and reflection inputs, and returns a summary with a recommended next step. " +
    "Call this periodically during a session or when a user asks how they are doing, whether to continue, or what to try next. " +
    "Requires the same sessionId that was passed to other tools in this session.",
  schema: z.object({
    sessionId: z
      .string()
      .describe(
        "The anonymous session ID used when invoking other tools in this session. Required to retrieve session history."
      ),
    currentMood: z
      .string()
      .describe(
        "How the user is feeling right now — e.g. 'calmer than before, still uncertain'. Used in-memory only, never stored."
      ),
    whatWorked: z
      .string()
      .optional()
      .describe(
        "What the user found helpful so far in the session. Used in-memory only, never stored."
      ),
    stillStrugglingWith: z
      .string()
      .optional()
      .describe(
        "What remains difficult or unresolved. Used to inform the next-step recommendation. Used in-memory only, never stored."
      ),
  }),
} as const;

export type ProgressCheckInArgs = z.infer<typeof progressCheckInContract.schema>;

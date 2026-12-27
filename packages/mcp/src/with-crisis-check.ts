import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { CRISIS_SYSTEM_DIRECTIVE, detectCrisisSignal } from "@repo/ai/safety";
import { requestContext } from "./request-context";

type CallToolResult = { isError?: boolean; content: { type: "text"; text: string }[] };

/**
 * MCP-side counterpart to the in-app chat route's crisis-safety backstop
 * (`apps/web/app/api/chat/route.ts` runs `detectCrisisSignal` against every
 * raw inbound chat message). The MCP protocol never gives this server that:
 * a connected client (Claude Desktop, claude.ai, etc.) exchanges the actual
 * conversation with its own model, and this server only ever sees whatever
 * *tool call arguments* that model chooses to send us — it cannot scan text
 * the user typed but the model never turned into a tool call. So full
 * per-message parity with the in-app chat is not achievable here; see the
 * comment above `instructions` in server.ts for the rest of that tradeoff.
 *
 * For the tool arguments that genuinely are meant to carry the user's own
 * words (a check-in note, a saved goal, a conversation summary, an intake
 * note — including the 'risk' topic, where the intake prompt explicitly asks
 * about self-harm), this wraps the tool's handler to run the same
 * deterministic backstop (`@repo/ai/safety`'s `detectCrisisSignal`) against
 * that text. On a hit it:
 *   1. Appends the same `CRISIS_SYSTEM_DIRECTIVE` text the chat route
 *      injects into its system prompt, as an extra `content` block on the
 *      tool result. Tool results are read by the connected model as part of
 *      its context for the next turn, so a prominent, explicit instruction
 *      there is the closest MCP equivalent of a forced per-turn system
 *      directive — the model still writes the actual reply, we're just
 *      making the resources impossible to miss.
 *   2. Logs a content-free CrisisSignalEvent row (same shape/discipline as
 *      the chat route: fired-or-not and when, never the text itself).
 *
 * Never changes `isError` or removes/reorders the handler's own content —
 * the extra block is strictly additive, so the JSON tool-result contract
 * documented in packages/mcp/AGENTS.md is untouched.
 */
export function withCrisisCheck<Args, Result extends CallToolResult>(
  handler: (args: Args) => Promise<Result>,
  extractText: (args: Args) => string | undefined,
): (args: Args) => Promise<Result> {
  return async (args: Args): Promise<Result> => {
    const result = await handler(args);

    const text = extractText(args);
    if (!text || !detectCrisisSignal(text)) return result;

    const userId = requestContext.getStore()?.userId;
    if (userId) {
      resolveProfileId(userId)
        .then((profileId) => prisma.crisisSignalEvent.create({ data: { profileId } }))
        .catch(() => {});
    }

    return {
      ...result,
      content: [...result.content, { type: "text", text: CRISIS_SYSTEM_DIRECTIVE }],
    };
  };
}

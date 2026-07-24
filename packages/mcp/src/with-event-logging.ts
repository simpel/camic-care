import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { requestContext } from "./request-context";

type CallToolResult = { isError?: boolean; content: unknown[] };

/**
 * Wraps a tool handler to log an McpToolEvent row per call: who, which
 * tool, when, how long, did it succeed. Never logs query text or any
 * other tool input/output content.
 *
 * Skips logging when there's no userId in the request context (the
 * dev-only MCP_API_KEY bypass path never calls requestContext.run).
 * Logging failures are swallowed so they never break the tool's actual
 * response.
 */
export function withEventLogging<Args, Result extends CallToolResult>(
  toolName: string,
  handler: (args: Args) => Promise<Result>,
  getTechniqueSlug?: (args: Args) => string | undefined,
): (args: Args) => Promise<Result> {
  return async (args: Args): Promise<Result> => {
    const userId = requestContext.getStore()?.userId;
    const start = Date.now();
    let success = true;

    try {
      const result = await handler(args);
      success = !result.isError;
      return result;
    } catch (err) {
      success = false;
      throw err;
    } finally {
      if (userId) {
        await resolveProfileId(userId)
          .then((profileId) =>
            prisma.mcpToolEvent.create({
              data: {
                profileId,
                toolName,
                success,
                durationMs: Date.now() - start,
                techniqueSlug: getTechniqueSlug?.(args),
              },
            }),
          )
          .catch(() => {});
      }
    }
  };
}

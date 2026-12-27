import { completeIntake as completeIntakeQuery, getCoveredIntakeTopics } from "@repo/db/queries";
import { isIntakeComplete, remainingIntakeTopics } from "@repo/ai/chat/intake-topics";
import { requestContext } from "./request-context";

export type IntakeCompleteResult =
  | { complete: true }
  | { complete: false; remaining: string[] };

/**
 * Mark the getting-to-know-you part as done, once every required topic has a
 * saved note. Refuses (rather than stamping completion early) when a
 * required topic is still missing — same rule chat's `intake_complete`
 * enforces via `isIntakeComplete`, just checked here instead of gated by
 * conditional tool registration, since MCP's stable tool list has no
 * per-request registration point.
 */
export async function completeIntake(): Promise<IntakeCompleteResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const covered = await getCoveredIntakeTopics(userId);
  if (!isIntakeComplete(covered)) {
    return { complete: false, remaining: remainingIntakeTopics(covered).map((t) => t.slug) };
  }

  await completeIntakeQuery(userId);
  return { complete: true };
}

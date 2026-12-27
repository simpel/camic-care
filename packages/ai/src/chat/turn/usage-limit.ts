import "server-only";
import { Prisma, prisma } from "@repo/db";

export type UsageLimit = {
  type: "usage_limit";
  periodEnd: string | null;
  currentPlanCredits: number | null;
};

/**
 * Ends a turn that can't be paid for: leaves an upgrade card on the thread and
 * says so to the caller.
 *
 * `returnPath` is where checkout sends them back to, so running out halfway
 * through a session returns to that session.
 */
export async function endOnUsageLimit({
  profileId,
  threadId,
  periodEnd,
  returnPath,
  alreadyShown = false,
}: {
  profileId: string;
  /** Null when there is no thread yet to leave the card on. */
  threadId: string | null;
  periodEnd: Date | null;
  returnPath: string;
  /** The thread already ends on this card, so another would only repeat it. */
  alreadyShown?: boolean;
}): Promise<UsageLimit> {
  const subscription = await prisma.subscription.findUnique({
    where: { profileId },
    select: { tier: { select: { credits: true } } },
  });
  const output = {
    periodEnd: periodEnd?.toISOString() ?? null,
    currentPlanCredits: subscription?.tier.credits ?? null,
  };

  if (threadId && !alreadyShown) {
    await prisma.$transaction([
      prisma.chatMessage.create({
        data: {
          threadId,
          role: "assistant",
          parts: [
            {
              type: "tool-upgrade_required",
              toolCallId: `usage-limit-${threadId}-${Date.now()}`,
              state: "output-available",
              input: {},
              output: { ...output, returnPath },
            },
          ] as unknown as Prisma.InputJsonValue,
        },
      }),
      prisma.chatThread.update({ where: { id: threadId }, data: { updatedAt: new Date() } }),
    ]);
  }

  return { type: "usage_limit", ...output };
}

/** Whether a stored turn is that card. */
export function isUsageLimitTurn(message: { role: string; parts: unknown } | undefined): boolean {
  return (
    message?.role === "assistant" &&
    Array.isArray(message.parts) &&
    message.parts.some((part) => (part as { type?: unknown })?.type === "tool-upgrade_required")
  );
}

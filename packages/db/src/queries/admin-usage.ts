import { prisma } from "../index";

export type AdminUsageActivity = {
  checkins: number;
  sessions: number;
  chatMessages: number;
};

/** Product-engagement counts for a window — check-ins logged, technique
 * sessions started, and user chat messages sent. Distinct from
 * `getAdminDigestWindowMetrics`'s signup/login/activation counts (that's the
 * acquisition funnel; this is usage once someone's already in). */
export async function getAdminUsageActivity(
  windowStart: Date,
  windowEnd: Date,
): Promise<AdminUsageActivity> {
  const createdInWindow = { gte: windowStart, lt: windowEnd };

  const [checkins, sessions, chatMessages] = await Promise.all([
    prisma.moodCheckin.count({ where: { createdAt: createdInWindow } }),
    prisma.chatThread.count({
      where: { kind: "session", createdAt: createdInWindow },
    }),
    prisma.chatMessage.count({
      where: { role: "user", createdAt: createdInWindow },
    }),
  ]);

  return { checkins, sessions, chatMessages };
}

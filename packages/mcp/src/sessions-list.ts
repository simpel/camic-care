import { prisma } from "@repo/db";
import { requestContext } from "./request-context";
import { sessionUrl } from "./site-url";

export const DEFAULT_SESSIONS_LIST_LIMIT = 20;
export const MAX_SESSIONS_LIST_LIMIT = 50;

export type SessionListItem = {
  id: string;
  title: string;
  createdAt: Date;
  url: string;
};

/**
 * Lightweight index of a user's saved sessions (title + date only, no
 * summary text) so browsing many of them stays cheap. Call sessions_get
 * with an id for the full summary.
 */
export async function listSessions(
  limit: number = DEFAULT_SESSIONS_LIST_LIMIT,
): Promise<SessionListItem[] | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const sessions = await prisma.conversationSummary.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_SESSIONS_LIST_LIMIT),
    select: { id: true, title: true, createdAt: true },
  });

  return sessions.map((session) => ({ ...session, url: sessionUrl(session.id) }));
}

import {
  DEFAULT_SESSIONS_LIST_LIMIT,
  MAX_SESSIONS_LIST_LIMIT,
  listUnifiedSessions,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { unifiedSessionUrl } from "./site-url";

export { DEFAULT_SESSIONS_LIST_LIMIT, MAX_SESSIONS_LIST_LIMIT };

export type SessionListItem = {
  id: string;
  title: string;
  createdAt: Date;
  status: "in_progress" | "completed";
  technique: string | null;
  /** Null for an exercise done on its own, which has no page. */
  url: string | null;
};

export type ListSessionsResult = { sessions: SessionListItem[] };

/**
 * Lightweight index of the user's sessions across both surfaces — saved
 * Claude conversations and in-app technique sessions — most recent first,
 * title/date/status only (no summary text, to keep this cheap when there
 * are many). Call sessions_get with an id for the full detail.
 */
export async function listSessions(
  limit: number = DEFAULT_SESSIONS_LIST_LIMIT,
): Promise<ListSessionsResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const sessions = await listUnifiedSessions(userId, limit);

  return {
    sessions: sessions.map((session) => ({
      id: session.id,
      title: session.title,
      createdAt: session.date,
      status: session.status,
      technique: session.technique,
      url: unifiedSessionUrl(session),
    })),
  };
}

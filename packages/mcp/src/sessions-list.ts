import {
  DEFAULT_SESSIONS_LIST_LIMIT,
  MAX_SESSIONS_LIST_LIMIT,
  listSessions as listSessionsQuery,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { sessionUrl } from "./site-url";

export { DEFAULT_SESSIONS_LIST_LIMIT, MAX_SESSIONS_LIST_LIMIT };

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

  const sessions = await listSessionsQuery(userId, limit);

  return sessions.map((session) => ({ ...session, url: sessionUrl(session.id) }));
}

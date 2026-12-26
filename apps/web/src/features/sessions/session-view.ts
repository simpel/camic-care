import {
  getPracticeSession,
  listThreadMessagesPage,
  MAX_THREAD_HISTORY_PAGE_SIZE,
  type PracticeSessionDetail,
} from "@repo/db/queries";
import type { SessionView } from "./types";

/** Everything the session screen needs, for the page and the panel alike. The
 * context brief stays on the server: it is written for the model. */
export async function loadSessionView(userId: string, id: string): Promise<SessionView | null> {
  const session = await getPracticeSession(userId, id);
  return session ? toSessionView(userId, session) : null;
}

async function toSessionView(userId: string, session: PracticeSessionDetail): Promise<SessionView> {
  const page = session.threadId
    ? await listThreadMessagesPage(userId, {
        threadId: session.threadId,
        limit: MAX_THREAD_HISTORY_PAGE_SIZE,
      })
    : { messages: [], hasMore: false };

  return {
    id: session.id,
    threadId: session.threadId,
    status: session.status,
    technique: session.technique,
    outcomeSummary: session.outcomeSummary,
    startedAt: session.startedAt.toISOString(),
    pre: session.pre,
    post: session.post,
    messages: page.messages.map((m) => ({
      id: m.id,
      role: m.role as SessionView["messages"][number]["role"],
      parts: m.parts as SessionView["messages"][number]["parts"],
    })),
    hasEarlier: page.hasMore,
  };
}

import { getUnifiedSession } from "@repo/db/queries";
import { requestContext } from "./request-context";
import { unifiedSessionUrl } from "./site-url";

const NO_SUMMARY_YET = "This session is still in progress; no summary yet.";

export type SessionDetail = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
  status: "in_progress" | "completed";
  technique: string | null;
  /** Null for an exercise done on its own, which has no page. */
  url: string | null;
};

export type GetSessionResult =
  | { status: "unauthenticated" }
  | { status: "not_found" }
  | { status: "ok"; session: SessionDetail };

/**
 * Full detail for one session across either surface — a saved Claude
 * conversation or an in-app technique session — scoped to the requesting
 * user so an id can't be used to read another user's session.
 */
export async function getSession(id: string): Promise<GetSessionResult> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return { status: "unauthenticated" };

  const result = await getUnifiedSession(userId, id);
  if (result.status === "not_found") return { status: "not_found" };

  const { session } = result;
  return {
    status: "ok",
    session: {
      id: session.id,
      title: session.title,
      summary: session.outcomeSummary ?? NO_SUMMARY_YET,
      createdAt: session.date,
      status: session.status,
      technique: session.technique,
      url: unifiedSessionUrl(session),
    },
  };
}

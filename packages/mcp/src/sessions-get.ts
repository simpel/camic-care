import { getSession as getSessionQuery } from "@repo/db/queries";
import { requestContext } from "./request-context";
import { sessionUrlFor } from "./site-url";

export type SessionDetail = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
  url: string;
};

export type GetSessionResult =
  | { status: "unauthenticated" }
  | { status: "not_found" }
  | { status: "ok"; session: SessionDetail };

/**
 * Full detail for one saved session, scoped to the requesting user so an
 * id can't be used to read another user's summary.
 */
export async function getSession(id: string): Promise<GetSessionResult> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return { status: "unauthenticated" };

  const result = await getSessionQuery(userId, id);
  if (result.status === "not_found") return { status: "not_found" };

  return {
    status: "ok",
    session: { ...result.session, url: sessionUrlFor(result.session) },
  };
}

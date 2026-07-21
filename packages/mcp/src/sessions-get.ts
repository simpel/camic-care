import { getSession as getSessionQuery } from "@repo/db/queries";
import { canAccessFeature } from "@repo/billing";
import { paidMemoryUpsellMessage } from "./paid-gate";
import { requestContext } from "./request-context";
import { sessionUrl } from "./site-url";

export type SessionDetail = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
  url: string;
};

export type GetSessionResult =
  | { status: "unauthenticated" }
  | { status: "locked"; message: string }
  | { status: "not_found" }
  | { status: "ok"; session: SessionDetail };

/**
 * Full detail for one saved session, scoped to the requesting user so an
 * id can't be used to read another user's summary.
 */
export async function getSession(id: string): Promise<GetSessionResult> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return { status: "unauthenticated" };

  if (!(await canAccessFeature(userId, "sessionHistory"))) {
    return { status: "locked", message: paidMemoryUpsellMessage("Reading a saved session") };
  }

  const result = await getSessionQuery(userId, id);
  if (result.status === "not_found") return { status: "not_found" };

  return {
    status: "ok",
    session: { ...result.session, url: sessionUrl(result.session.id) },
  };
}

import { headers } from "next/headers";
import { auth } from "@/lib/auth";

type SessionWithRole = { user: { role?: string | null } } | null | undefined;

/**
 * Whether a role string counts as admin. The single source of truth behind
 * `isAdminSession`/`requireAdmin` below — nothing else should compare a role
 * to `"admin"` directly.
 */
function isAdminRole(role: string | null | undefined): boolean {
  return role === "admin";
}

/**
 * Whether a session belongs to an admin (`User.role === "admin"`) — the
 * single predicate every `/admin` surface and admin-only action should call,
 * so "what counts as admin" can't drift between call sites. `@repo/billing`'s
 * `getEntitlements().isAdmin` reads the same `role` field but stays a
 * separate informational flag — being an admin grants no paid AI features by
 * itself, unrelated to the content-management CMS this predicate protects.
 */
export function isAdminSession(session: SessionWithRole): boolean {
  return isAdminRole(session?.user.role);
}

/**
 * Throws if the current session isn't an admin — callers catch and map to a
 * 403/notFound. Returns the session so callers that need the acting admin's
 * own id (e.g. to guard against self-demotion) don't have to fetch it twice.
 * Checks `!session` explicitly (rather than delegating whole-session null
 * checking to `isAdminSession`) purely so TypeScript can narrow `session` to
 * non-null for the `return` below.
 */
export async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || !isAdminRole(session.user.role)) {
    throw new Error("Forbidden");
  }
  return session;
}

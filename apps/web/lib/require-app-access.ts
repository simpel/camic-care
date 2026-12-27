import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@repo/db";
import { hasAccess, resolveProfileId } from "@repo/db/queries";
import { activateProfileAccess } from "@repo/billing";
import { auth } from "@/lib/auth";
import { signInUrl } from "@/lib/redirect";

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

export type AppAccessResult =
  | { status: "no-session" }
  | { status: "no-access"; email: string }
  | { status: "ok"; session: Session };

/**
 * The single access gate every authed app surface should call — pages, API
 * routes, and the MCP transport alike. Since `databaseHooks.user.create`
 * (lib/auth.tsx) no longer rejects account creation for invite reasons, a
 * valid session no longer implies access: `hasAccess` (packages/db/src/
 * queries/invites.ts) is the actual check, computed dynamically from
 * `InviteCode` state rather than a persisted flag, which is what makes it
 * self-healing — an admin inviting an already-existing blocked account is
 * picked up on this exact call, no separate reactivation step needed.
 *
 * Does not redirect itself (different callers want different redirect
 * targets/query strings) — it classifies and lets the caller decide. On
 * `"ok"` for a profile with no `BillingAccount` yet, lazily runs
 * `activateProfileAccess` before returning — covers both a genuine first
 * sign-in and a previously-blocked profile whose invite just landed.
 */
export async function checkAppAccess(): Promise<AppAccessResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { status: "no-session" };
  return checkAccessForSession(session);
}

/**
 * The same gate as `checkAppAccess`, split out for a caller that has already
 * fetched the session itself (e.g. to kick off other session-dependent work
 * — `getMainThread`, etc. — in parallel with this check rather than waiting
 * on it first). Never returns `"no-session"`, since the caller already has
 * one.
 */
export async function checkAccessForSession(
  session: Session,
): Promise<Exclude<AppAccessResult, { status: "no-session" }>> {
  const email = session.user.email;
  // Independent of each other — `resolveProfileId` doesn't depend on the
  // invite-access outcome, just on `session.user.id`.
  const [accessOk, profileId] = await Promise.all([hasAccess(email), resolveProfileId(session.user.id)]);
  if (!accessOk) {
    return { status: "no-access", email };
  }

  const billingAccount = await prisma.billingAccount.findUnique({
    where: { profileId },
    select: { id: true },
  });
  if (!billingAccount) {
    await activateProfileAccess(profileId, email);
  }

  return { status: "ok", session };
}

/**
 * Convenience wrapper for a server component/page: redirects to sign-in (no
 * session) or `/waitlist` with the email prefilled (no access), otherwise
 * returns the session. `pathname` is preserved on the sign-in redirect the
 * same way `signInUrl` already does everywhere else.
 */
export async function requireAppAccess(pathname: string | null): Promise<Session> {
  const result = await checkAppAccess();
  if (result.status === "no-session") {
    redirect(signInUrl(pathname));
  }
  if (result.status === "no-access") {
    redirect(`/waitlist?email=${encodeURIComponent(result.email)}`);
  }
  return result.session;
}

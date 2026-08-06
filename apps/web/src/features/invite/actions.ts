"use server";

import { resolveInviteCode } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/redirect";

const RESOLVE_ERROR_MESSAGES: Record<
  Exclude<Awaited<ReturnType<typeof resolveInviteCode>>["status"], "ok">,
  string
> = {
  invalid: "This invite link isn't valid.",
  revoked: "This invite has been revoked.",
  expired: "This invite has expired.",
  consumed: "This invite has already been used.",
};

export type SendInviteMagicLinkResult = { status: "ok" } | { status: "error"; message: string };

/** Re-validates the code server-side (never trust the client's earlier read)
 * and fires a magic-link at the email it's bound to — the invite itself
 * isn't consumed here, only at actual account creation (see lib/auth.ts's
 * `user.create.before` hook), so clicking "Continue" and then abandoning the
 * email never burns the invite. */
export async function sendInviteMagicLink(
  rawCode: string,
  redirectTarget: string | null,
): Promise<SendInviteMagicLinkResult> {
  const resolved = await resolveInviteCode(rawCode);
  if (resolved.status !== "ok") {
    return { status: "error", message: RESOLVE_ERROR_MESSAGES[resolved.status] };
  }

  await auth.api.signInMagicLink({
    body: {
      email: resolved.email,
      callbackURL: safeRedirectPath(redirectTarget) ?? "/you",
    },
    headers: new Headers(),
  });

  return { status: "ok" };
}

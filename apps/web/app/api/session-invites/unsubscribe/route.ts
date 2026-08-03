import { prisma } from "@repo/db";
import { handleUnsubscribeRequest } from "@/lib/email-unsubscribe";

/**
 * One-click unsubscribe link target from session-invite emails
 * (?u=<userId>&t=<hex hmac-sha256(userId, REPORT_UNSUBSCRIBE_SECRET)>, see
 * apps/web/lib/email-unsubscribe.ts — the same signing key every email
 * type shares). Deliberately unauthenticated: the HMAC authorizes the
 * write, not a cookie. Flips only `SessionInvitePreference.enabled` to
 * false, leaving check-in emails and progress reports (and their own
 * unsubscribe routes) untouched.
 */
export async function GET(request: Request) {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const settingsUrl = `${appBase}/profile/settings`;

  return handleUnsubscribeRequest(request, {
    settingsUrl,
    logLabel: "session-invites/unsubscribe",
    copy: {
      invalidTitle: "Link not valid",
      invalidMessage:
        "This unsubscribe link is invalid or has expired. You can manage your session-invite settings from your account instead.",
      errorTitle: "Something went wrong",
      errorMessage:
        "We couldn't update your session-invite settings just now. You can turn them off from your account instead.",
      successTitle: "Unsubscribed",
      successMessage: "You won't receive session-invite emails anymore. You can turn them back on in Settings.",
    },
    // Only turn the preference off — never create a row here. There's
    // nothing to send without an explicit enabled=true row already, so a
    // missing row means there was never anything to unsubscribe from.
    apply: async (profileId) => {
      await prisma.sessionInvitePreference.updateMany({
        where: { profileId },
        data: { enabled: false },
      });
    },
  });
}

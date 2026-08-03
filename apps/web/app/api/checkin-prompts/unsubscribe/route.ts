import { prisma } from "@repo/db";
import { handleUnsubscribeRequest } from "@/lib/email-unsubscribe";

/**
 * One-click unsubscribe link target from weekly check-in emails
 * (?u=<userId>&t=<hex hmac-sha256(userId, REPORT_UNSUBSCRIBE_SECRET)>, see
 * apps/web/lib/email-unsubscribe.ts — the same signing key every email
 * type shares). Deliberately unauthenticated: the HMAC authorizes the
 * write, not a cookie. This flips only `CheckinEmailPreference.enabled`
 * to false, leaving the progress-report preference (and its own
 * unsubscribe route) untouched.
 */
export async function GET(request: Request) {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const settingsUrl = `${appBase}/profile/settings`;

  return handleUnsubscribeRequest(request, {
    settingsUrl,
    logLabel: "checkin-prompts/unsubscribe",
    copy: {
      invalidTitle: "Link not valid",
      invalidMessage:
        "This unsubscribe link is invalid or has expired. You can manage your check-in email settings from your account instead.",
      errorTitle: "Something went wrong",
      errorMessage:
        "We couldn't update your check-in email settings just now. You can turn them off from your account instead.",
      successTitle: "Unsubscribed",
      successMessage: "You won't receive weekly check-in emails anymore. You can turn them back on in Settings.",
    },
    // Only turn the prompt off — never create a row here. Creating a
    // (default-off) preference on unsubscribe would be a no-op at best; if
    // a row exists we flip enabled=false, otherwise there's nothing to
    // send anyway (the cron only mails users with an explicit enabled=true
    // row).
    apply: async (profileId) => {
      await prisma.checkinEmailPreference.updateMany({
        where: { profileId },
        data: { enabled: false },
      });
    },
  });
}

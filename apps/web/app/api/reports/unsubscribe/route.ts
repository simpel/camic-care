import { prisma } from "@repo/db";
import { handleUnsubscribeRequest } from "@/lib/email-unsubscribe";

/**
 * One-click unsubscribe link target from progress-report emails
 * (?u=<userId>&t=<hex hmac-sha256(userId, REPORT_UNSUBSCRIBE_SECRET)>, see
 * apps/web/lib/email-unsubscribe.ts and the link the cron route builds
 * with it). Deliberately unauthenticated — a recipient clicking from their
 * inbox is very unlikely to have an active browser session, and the HMAC
 * itself is what authorizes the write, not a cookie. Flips only the report
 * preference off; the separate check-in reminder opt-in has its own route.
 */
export async function GET(request: Request) {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030").replace(/\/$/, "");
  const settingsUrl = `${appBase}/profile/settings`;

  return handleUnsubscribeRequest(request, {
    settingsUrl,
    logLabel: "reports/unsubscribe",
    copy: {
      invalidTitle: "Link not valid",
      invalidMessage:
        "This unsubscribe link is invalid or has expired. You can manage your progress-report settings from your account instead.",
      errorTitle: "Something went wrong",
      errorMessage: "We couldn't update your report settings just now. You can turn reports off from your account instead.",
      successTitle: "Unsubscribed",
      successMessage: "You won't receive progress reports anymore. You can turn them back on in Settings.",
    },
    apply: async (profileId) => {
      await prisma.reportPreference.upsert({
        where: { profileId },
        create: { profileId, cadence: "off" },
        update: { cadence: "off" },
      });
    },
  });
}

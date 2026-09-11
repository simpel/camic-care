"use server";

import { headers } from "next/headers";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { joinWaitlist as joinWaitlistEntry } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { WaitlistConfirmationEmail } from "@repo/ui/emails/waitlist-confirmation";
import { getEmailSender } from "@/lib/email-sender";
import { APP_NAME } from "@/lib/app-name";
import { waitlistSchema } from "./schema";
import { callerIp, rateLimit } from "@/lib/rate-limit";

export type JoinWaitlistResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Five signups per IP per hour.
 *
 * This action is unauthenticated and sends a Resend email to whatever address
 * it is handed, so without a ceiling it is a way to have this domain deliver
 * unsolicited mail to an arbitrary list — reputation damage first, Resend spend
 * second. The repeat-email case was already safe (`joinWaitlistEntry` returns
 * `"created"` only once per address, so a resend never fires twice); the open
 * case was a script walking *distinct* addresses, which this bounds.
 *
 * Five is generous for the real flow — one person, one address, maybe a typo
 * and a correction — and the limiter is per-instance, so see
 * `lib/rate-limit.ts` on why a Vercel WAF rule belongs alongside it rather
 * than instead of it.
 */
const WAITLIST_LIMIT = { limit: 5, windowMs: 60 * 60 * 1000 };

export async function joinWaitlist(rawEmail: string): Promise<JoinWaitlistResult> {
  const parsed = waitlistSchema.shape.email.safeParse(rawEmail);
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const limit = rateLimit(`waitlist:${await callerIp()}`, WAITLIST_LIMIT);
  if (!limit.ok) {
    return {
      status: "error",
      message: "Too many signups from here just now. Try again in a little while.",
    };
  }

  const outcome = await joinWaitlistEntry(parsed.data);
  if (outcome === "created") {
    // The waitlist row is already saved regardless of what happens next — a
    // failed confirmation send shouldn't block or roll back the signup, so
    // this is fire-and-forget with just a log on failure. Admins are no
    // longer notified per-signup — see app/api/cron/admin-digest, which
    // rolls this up into the daily digest instead.
    await sendConfirmationEmail(parsed.data).catch((error) => {
      console.error("Error sending waitlist confirmation email:", error);
    });
  }

  return { status: "ok" };
}

/**
 * The signed-in path: joins the waiting list with the session's own email
 * rather than one typed into a form. `/waitlist` is where an authenticated
 * account with no invite lands (see lib/require-app-access.ts), and asking
 * that visitor to retype an address we're already holding is the one thing
 * this page shouldn't do. Reads the email server-side on purpose — a
 * client-supplied one would make this action a way to add arbitrary addresses
 * to the list under someone else's session.
 */
export async function joinWaitlistAsCurrentUser(): Promise<JoinWaitlistResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return { status: "error", message: "Your session expired. Sign in again to join." };
  }
  // Shares `joinWaitlist`'s rate limit. Harmless for this path — the address
  // is the session's own, so repeat calls are idempotent and never reach the
  // send — and keeping one entry point means the limit can't be routed around
  // by signing in first.
  return joinWaitlist(session.user.email);
}

async function sendConfirmationEmail(email: string): Promise<void> {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030").replace(/\/$/, "");
  const html = await render(<WaitlistConfirmationEmail privacyUrl={`${appBase}/privacy`} />);

  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from: getEmailSender(),
    to: email,
    subject: `You're on the ${APP_NAME} waiting list`,
    html,
  });
}

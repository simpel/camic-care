"use server";

import { headers } from "next/headers";
import { render } from "react-email";
import { Resend } from "resend";
import { joinWaitlist as joinWaitlistEntry } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { WaitlistConfirmationEmail } from "@repo/ui/emails/waitlist-confirmation";
import { CONTACT_EMAIL } from "@/lib/contact-email";
import { getEmailSender } from "@/lib/email-sender";
import { APP_NAME } from "@/lib/app-name";
import { waitlistSchema } from "./schema";

export type JoinWaitlistResult = { status: "ok" } | { status: "error"; message: string };

export async function joinWaitlist(rawEmail: string): Promise<JoinWaitlistResult> {
  const parsed = waitlistSchema.shape.email.safeParse(rawEmail);
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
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
  return joinWaitlist(session.user.email);
}

async function sendConfirmationEmail(email: string): Promise<void> {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030").replace(/\/$/, "");
  const html = await render(<WaitlistConfirmationEmail privacyUrl={`${appBase}/privacy`} />);

  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from: getEmailSender(),
    replyTo: CONTACT_EMAIL,
    to: email,
    subject: `You're on the ${APP_NAME} waiting list`,
    html,
  });
}

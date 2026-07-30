"use server";

import { render } from "@react-email/render";
import { Resend } from "resend";
import { z } from "zod";
import { joinWaitlist as joinWaitlistEntry } from "@repo/db/queries";
import { WaitlistConfirmationEmail } from "@/emails/waitlist-confirmation";
import { getEmailSender } from "@/lib/email-sender";
import { APP_NAME } from "@/lib/app-name";

const emailSchema = z.string().trim().toLowerCase().email();

export type JoinWaitlistResult = { status: "ok" } | { status: "error"; message: string };

export async function joinWaitlist(rawEmail: string): Promise<JoinWaitlistResult> {
  const parsed = emailSchema.safeParse(rawEmail);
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

async function sendConfirmationEmail(email: string): Promise<void> {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const html = await render(<WaitlistConfirmationEmail privacyUrl={`${appBase}/privacy`} />);

  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from: getEmailSender(),
    to: email,
    subject: `You're on the ${APP_NAME} waiting list`,
    html,
  });
}

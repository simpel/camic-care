import { NextResponse } from "next/server";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { joinWaitlist } from "@repo/db/queries";
import { WaitlistConfirmationEmail } from "@repo/ui/emails/waitlist-confirmation";
import { getEmailSender } from "@/lib/email-sender";
import { verifyWaitlistJoinToken } from "@/lib/waitlist-join-link";
import { APP_NAME } from "@/lib/app-name";

/**
 * One-click "join the waiting list" link target from
 * emails/waitlist-join-prompt.tsx — the email a magic-link request sends
 * instead of a sign-in link when the address has no account and no active
 * invite (lib/auth.ts's `sendMagicLink`). Deliberately unauthenticated, like
 * the unsubscribe routes: the HMAC pair in the query string is what
 * authorizes the join, not a session. Lands on the same `/waitlist/joined`
 * confirmation the standalone /waitlist form's own submission redirects to
 * (join-waitlist-form.tsx), so there's one "you're on the list" page
 * regardless of which path got someone there.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const email = url.searchParams.get("email");
  const token = url.searchParams.get("t");
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

  if (!email || !token || !verifyWaitlistJoinToken(email, token)) {
    return NextResponse.redirect(`${appBase}/waitlist`);
  }

  const outcome = await joinWaitlist(email);
  if (outcome === "created") {
    const html = await render(<WaitlistConfirmationEmail privacyUrl={`${appBase}/privacy`} />);
    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: getEmailSender(),
      to: email,
      subject: `You're on the ${APP_NAME} waiting list`,
      html,
    }).catch((error) => {
      console.error("Error sending waitlist confirmation email:", error);
    });
  }

  return NextResponse.redirect(`${appBase}/waitlist/joined`);
}

import { render } from "react-email";
import { Resend } from "resend";
import { prisma } from "@repo/db";
import { inviteEmail } from "@repo/db/queries";
import { InviteCodeEmail } from "@repo/ui/emails/invite-code";
import { auth, systemMagicLinkCaptureHeaders } from "@/lib/auth";
import { CONTACT_EMAIL } from "@/lib/contact-email";
import { getEmailSender } from "@/lib/email-sender";
import { requireAdmin } from "@/lib/require-admin";

/** Mints a real Better Auth magic-link token for `email` without sending its
 * own generic "Sign in" email — the same server-side capture pattern
 * `app/api/cron/checkin-prompts/route.tsx` uses — so the invite email below
 * can embed the real verify URL directly and be the only email sent. */
async function mintMagicLinkToken(email: string): Promise<string> {
  const captureHeaders = systemMagicLinkCaptureHeaders();
  if (!captureHeaders) {
    throw new Error("CRON_SECRET is not set");
  }
  globalThis.__systemMagicLinkToken = undefined;
  await auth.api.signInMagicLink({ body: { email }, headers: captureHeaders });
  const token = globalThis.__systemMagicLinkToken;
  globalThis.__systemMagicLinkToken = undefined;
  if (!token) {
    throw new Error("failed to mint magic-link token");
  }
  return token;
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdmin();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : undefined;

    const entry = await prisma.waitlistEntry.findUnique({ where: { id } });
    if (!entry) {
      return Response.json({ error: "Waitlist entry not found" }, { status: 404 });
    }

    const { code, email } = await inviteEmail(entry.email, { createdByUserId: session.user.id });

    const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030").replace(
      /\/$/,
      "",
    );
    const magicLinkToken = await mintMagicLinkToken(email);
    const verifyUrl =
      `${appBase}/api/auth/magic-link/verify?token=${encodeURIComponent(magicLinkToken)}` +
      `&callbackURL=${encodeURIComponent("/you")}`;

    const html = await render(
      <InviteCodeEmail verifyUrl={verifyUrl} privacyUrl={`${appBase}/privacy`} note={note} />,
    );

    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: getEmailSender(),
      replyTo: CONTACT_EMAIL,
      to: email,
      subject: "You're in",
      html,
    });

    return Response.json({ success: true, code, email });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error sending invite code:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

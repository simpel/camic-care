import { render } from "react-email";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { formatCents } from "@repo/billing/plans";
import { getBasePriceUsdCents } from "@repo/billing";
import {
  createAdminDigestLog,
  getAdminDigestSnapshot,
  getAdminDigestWindowMetrics,
  getAdminEmails,
  getLastAdminDigestLog,
} from "@repo/db/queries";
import { AdminDigestEmail, type AdminDigestRow } from "@repo/ui/emails/admin-digest";
import { CONTACT_EMAIL } from "@/lib/contact-email";
import { getEmailSender } from "@/lib/email-sender";

// One aggregate read (a handful of counts) plus at most one Resend send —
// no per-row draining needed, unlike the other crons, since this reports one
// number per metric rather than acting on a backlog of due rows.
export const maxDuration = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

function formatWindowLabel(windowStart: Date, windowEnd: Date): string {
  const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${fmt.format(windowStart)} – ${fmt.format(windowEnd)}`;
}

function signedDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : `${delta}`;
}

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never read as "no auth
  // required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const windowEnd = new Date();
  const lastLog = await getLastAdminDigestLog();
  // First run ever: report the last 24h rather than every signup since the
  // dawn of time.
  const windowStart = lastLog?.windowEnd ?? new Date(windowEnd.getTime() - DAY_MS);

  const [activity, basePriceUsdCents] = await Promise.all([
    getAdminDigestWindowMetrics(windowStart, windowEnd),
    getBasePriceUsdCents(),
  ]);
  const snapshot = await getAdminDigestSnapshot(basePriceUsdCents);

  const rows: AdminDigestRow[] = [];
  if (activity.newSignups > 0) rows.push({ label: "New signups", value: `${activity.newSignups}` });
  if (activity.waitlistSignups > 0) {
    rows.push({ label: "Waitlist signups", value: `${activity.waitlistSignups}` });
  }
  if (activity.logins > 0) rows.push({ label: "Logins", value: `${activity.logins}` });
  if (activity.sessionsStarted > 0) {
    rows.push({ label: "Sessions started", value: `${activity.sessionsStarted}` });
  }
  if (activity.activatedInviteCodes > 0) {
    rows.push({ label: "Invite codes activated", value: `${activity.activatedInviteCodes}` });
  }
  // The one row here that's a prompt-health signal rather than a growth
  // number: turns where the model was told to lead with crisis resources and
  // didn't, so the backstop had to add them. Every affected user still got a
  // compliant reply — this says the directive needs attention, not that
  // someone was let down.
  if (activity.crisisComplianceFailures > 0) {
    rows.push({
      label: "Crisis directive not followed",
      value: `${activity.crisisComplianceFailures}`,
    });
  }

  // Cumulative totals only get a row when they moved since the last logged
  // run — a digest reports *changes*, not a restatement of yesterday's totals.
  const userDelta = snapshot.totalUsers - (lastLog?.totalUsers ?? snapshot.totalUsers);
  if (userDelta !== 0) {
    rows.push({ label: "Total users", value: `${snapshot.totalUsers} (${signedDelta(userDelta)})` });
  }

  const mrrDelta = snapshot.mrrCents - (lastLog?.mrrCents ?? snapshot.mrrCents);
  if (mrrDelta !== 0) {
    rows.push({
      label: "MRR",
      value: `${formatCents(snapshot.mrrCents)} (${mrrDelta > 0 ? "+" : "-"}${formatCents(Math.abs(mrrDelta))})`,
    });
  }

  let emailSentAt: Date | null = null;

  if (rows.length > 0) {
    const adminEmails = await getAdminEmails();
    if (adminEmails.length > 0) {
      const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030").replace(/\/$/, "");
      const html = await render(
        <AdminDigestEmail
          dashboardUrl={`${appBase}/admin/dashboard`}
          windowLabel={formatWindowLabel(windowStart, windowEnd)}
          rows={rows}
        />,
      );

      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: getEmailSender(),
        replyTo: CONTACT_EMAIL,
        to: adminEmails,
        subject: "Daily activity digest",
        html,
      });
      emailSentAt = new Date();
    }
  }

  await createAdminDigestLog({
    windowStart,
    windowEnd,
    emailSentAt,
    totalUsers: snapshot.totalUsers,
    activeSubscriptions: snapshot.activeSubscriptions,
    mrrCents: snapshot.mrrCents,
  });

  console.log(
    `[cron/admin-digest] done rows=${rows.length} sent=${emailSentAt !== null} windowStart=${windowStart.toISOString()} windowEnd=${windowEnd.toISOString()}`,
  );

  return NextResponse.json({ rows: rows.length, sent: emailSentAt !== null });
}

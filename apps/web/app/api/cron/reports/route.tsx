import { render } from "@react-email/render";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import {
  formatPeriodLabel,
  generateReportContent,
  type ReportCadence,
  type ReportContent,
} from "@repo/ai/reports";
import { sweepUnreportedUsage } from "@repo/billing";
import { Prisma, prisma } from "@repo/db";
import { ProgressReportEmail } from "@/emails/progress-report";
import { learnUrl } from "@/lib/learn";
import { reportUnsubscribeUrl } from "@/lib/report-unsubscribe";

// Generation (one `runGenerateObject` call at the "smart" tier) plus a
// Resend send per due user, times up to BATCH_SIZE users, comfortably fits
// inside Vercel's max serverless duration on the plans this app targets.
export const maxDuration = 300;

const PAID_STATUSES = ["active", "trialing", "past_due"];

/** Due users processed per invocation. The route is meant to be hit
 * hourly (see /vercel.json) and drains whatever's due a batch at a time,
 * rather than trying to process an unbounded backlog in one request. */
const BATCH_SIZE = 10;

const SWEEP_LIMIT = 100;

type Candidate = {
  userId: string;
  email: string;
  cadence: ReportCadence;
  periodStart: Date;
  periodEnd: Date;
};

type Outcome = "sent" | "skipped" | "failed";

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Monday 00:00 UTC of the ISO week containing `date` (or `date` itself,
 * if it's already a Monday at midnight UTC). */
function mostRecentMondayUtc(date: Date): Date {
  const day = startOfUtcDay(date);
  const weekday = day.getUTCDay(); // 0 = Sunday ... 6 = Saturday
  const daysSinceMonday = weekday === 0 ? 6 : weekday - 1;
  day.setUTCDate(day.getUTCDate() - daysSinceMonday);
  return day;
}

/**
 * Deterministic weekly period, a pure function of `now`: the most recently
 * *completed* ISO week, [Monday, next Monday). Example: invoked on
 * Tuesday 2026-07-21T09:00:00Z, "this Monday" is 2026-07-20, so the period
 * is [2026-07-13T00:00:00Z, 2026-07-20T00:00:00Z) — last week. Every
 * hourly invocation during the current ISO week computes these same
 * boundaries; they only shift forward 7 days once the next Monday passes.
 */
function weeklyPeriod(now: Date): { periodStart: Date; periodEnd: Date } {
  const periodEnd = mostRecentMondayUtc(now);
  const periodStart = new Date(periodEnd);
  periodStart.setUTCDate(periodStart.getUTCDate() - 7);
  return { periodStart, periodEnd };
}

/**
 * Deterministic monthly period, a pure function of `now`: the most
 * recently completed calendar month, [1st of last month, 1st of this
 * month). Example: invoked on 2026-07-21, period is
 * [2026-06-01T00:00:00Z, 2026-07-01T00:00:00Z) — June.
 */
function monthlyPeriod(now: Date): { periodStart: Date; periodEnd: Date } {
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return { periodStart, periodEnd };
}

/**
 * Renders a generated report's sections into simple Markdown for
 * `NarrativeReport.bodyMarkdown` — an archival/debuggable record of what
 * was sent, independent of the HTML email rendering.
 */
function toMarkdown(content: ReportContent): string {
  const lines: string[] = [`# ${content.subject}`, "", content.greeting, ""];
  for (const section of content.sections) {
    lines.push(`## ${section.heading}`, "", section.body);
    if (section.learnSlug) {
      lines.push("", `[Learn more](${learnUrl(section.learnSlug, { absolute: true })})`);
    }
    lines.push("");
  }
  lines.push(content.encouragement);
  return lines.join("\n").trim();
}

/**
 * Finds paid users due for a report right now: an active/trialing/past_due
 * subscription, an effective cadence (ReportPreference.cadence, default
 * "weekly" when no row exists) that isn't "off", and no NarrativeReport
 * row yet for (userId, cadence, the current period's periodStart) — that
 * absence is the entire "due" check, since a claim row is created for
 * every outcome (sent OR skipped-no-activity), not just successful sends.
 * Caps the result at BATCH_SIZE.
 */
async function loadDueCandidates(now: Date): Promise<Candidate[]> {
  const weekly = weeklyPeriod(now);
  const monthly = monthlyPeriod(now);

  const subscriptions = await prisma.subscription.findMany({
    where: { status: { in: PAID_STATUSES } },
    select: {
      userId: true,
      user: { select: { email: true, reportPreference: { select: { cadence: true } } } },
    },
  });

  const candidates: Candidate[] = [];
  for (const sub of subscriptions) {
    const rawCadence = sub.user.reportPreference?.cadence ?? "weekly";
    if (rawCadence !== "weekly" && rawCadence !== "monthly") continue; // "off", or unrecognized — skip
    const { periodStart, periodEnd } = rawCadence === "weekly" ? weekly : monthly;
    candidates.push({
      userId: sub.userId,
      email: sub.user.email,
      cadence: rawCadence,
      periodStart,
      periodEnd,
    });
  }

  if (candidates.length === 0) return [];

  const alreadyClaimed = await prisma.narrativeReport.findMany({
    where: {
      OR: candidates.map((c) => ({
        userId: c.userId,
        cadence: c.cadence,
        periodStart: c.periodStart,
      })),
    },
    select: { userId: true, cadence: true, periodStart: true },
  });
  const claimedKeys = new Set(
    alreadyClaimed.map((c) => `${c.userId}|${c.cadence}|${c.periodStart.toISOString()}`),
  );

  return candidates
    .filter((c) => !claimedKeys.has(`${c.userId}|${c.cadence}|${c.periodStart.toISOString()}`))
    .slice(0, BATCH_SIZE);
}

/**
 * Processes one due user: claim -> generate -> send -> finalize. The claim
 * (`NarrativeReport.create`) happens first and is what makes this safe to
 * run from overlapping/retried cron invocations — a unique-constraint hit
 * (P2002 on [userId, cadence, periodStart]) means another invocation
 * already owns this user's report for this period, so this call backs off
 * rather than double-sending.
 *
 * - No activity in the period (`generateReportContent` returns `null`):
 *   the claim row is kept as-is (subject/bodyMarkdown/sentAt all stay
 *   null from `create()`) — this null-sentAt row *is* the "skipped, no
 *   activity" marker, and its mere existence is what stops the next tick
 *   from retrying this user for the same period.
 * - Generation or send failure: the claim row is deleted so the *next*
 *   hourly tick retries this user instead of losing them silently for the
 *   rest of the period (a crash mid-send is indistinguishable from one
 *   that hasn't started yet, so retrying is the safe default — Resend
 *   sends aren't a problem to retry since a prior attempt, if it actually
 *   reached Resend, would have already had its claim row updated to
 *   sentAt on success).
 */
async function processCandidate(candidate: Candidate): Promise<Outcome> {
  let claim: { id: string };
  try {
    claim = await prisma.narrativeReport.create({
      data: {
        userId: candidate.userId,
        cadence: candidate.cadence,
        periodStart: candidate.periodStart,
        periodEnd: candidate.periodEnd,
      },
      select: { id: true },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return "skipped";
    }
    throw err;
  }

  try {
    const content = await generateReportContent(
      candidate.userId,
      candidate.cadence,
      candidate.periodStart,
      candidate.periodEnd,
      // No `defer`: this is already a cron invocation with no request/
      // response to send before finishing background work, so the LLM
      // usage-reporting call inside runGenerateObject just fires inline.
      // Anything that doesn't make it to Stripe is caught by
      // sweepUnreportedUsage() below, at the end of this same invocation.
    );

    if (!content) {
      return "skipped";
    }

    const unsubscribeUrl = reportUnsubscribeUrl(candidate.userId);
    if (!unsubscribeUrl) {
      // Fail closed: never send a progress-report email without a working
      // one-click unsubscribe link.
      throw new Error("REPORT_UNSUBSCRIBE_SECRET is not set");
    }

    const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const settingsUrl = `${appBase}/dashboard/settings`;
    const dashboardUrl = `${appBase}/dashboard/insights`;
    const periodLabel = formatPeriodLabel(candidate.cadence, candidate.periodStart, candidate.periodEnd);

    const html = await render(
      <ProgressReportEmail
        content={content}
        periodLabel={periodLabel}
        dashboardUrl={dashboardUrl}
        settingsUrl={settingsUrl}
        unsubscribeUrl={unsubscribeUrl}
      />,
    );

    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: process.env.EMAIL_FROM ?? "onboarding@resend.dev",
      to: candidate.email,
      subject: content.subject,
      html,
      headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
    });

    await prisma.narrativeReport.update({
      where: { id: claim.id },
      data: {
        subject: content.subject,
        bodyMarkdown: toMarkdown(content),
        sentAt: new Date(),
      },
    });

    return "sent";
  } catch (err) {
    console.error(
      `[cron/reports] failed for user ${candidate.userId} (${candidate.cadence}, ${candidate.periodStart.toISOString()})`,
      err,
    );
    await prisma.narrativeReport.delete({ where: { id: claim.id } }).catch((deleteErr) => {
      console.error(`[cron/reports] failed to release claim ${claim.id} for retry`, deleteErr);
    });
    return "failed";
  }
}

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const candidates = await loadDueCandidates(now);

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const candidate of candidates) {
    const outcome = await processCandidate(candidate);
    if (outcome === "sent") sent += 1;
    else if (outcome === "skipped") skipped += 1;
    else failed += 1;
  }

  const swept = await sweepUnreportedUsage(SWEEP_LIMIT);

  return NextResponse.json({
    processed: candidates.length,
    sent,
    skipped,
    failed,
    swept,
  });
}

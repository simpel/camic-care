import { render } from "@react-email/render";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import {
  formatPeriodLabel,
  generateReportContent,
  type ReportCadence,
  type ReportContent,
} from "@repo/ai/reports";
import { paidProfileWhere, sweepUnreportedUsage } from "@repo/billing";
import { Prisma, prisma } from "@repo/db";
import { ProgressReportEmail } from "@/emails/progress-report";
import { learnUrl } from "@/lib/learn";
import { reportUnsubscribeUrl } from "@/lib/email-unsubscribe";
import { getEmailSender } from "@/lib/email-sender";

// Generation (one `runGenerateObject` call for the "report" feature) plus a
// Resend send per due user, times up to BATCH_SIZE users, comfortably fits
// inside Vercel's max serverless duration on the plans this app targets.
export const maxDuration = 300;

/** Due users loaded per query. The route is hit once a day (see
 * /vercel.json), so a single invocation keeps draining batch after batch
 * until nothing is due or the time budget runs out — it cannot lean on
 * frequent re-ticks the way an hourly schedule could. */
const BATCH_SIZE = 10;

/** Stop starting new users once this much of maxDuration is spent, leaving
 * headroom for the in-flight user + the usage sweep to finish cleanly.
 * Anything still due after the budget is picked up by the next daily run
 * (or a manual `curl` with the bearer secret). */
const TIME_BUDGET_MS = 240_000;

const SWEEP_LIMIT = 100;

type Candidate = {
  // The Profile owns the subscription, the report claim, and the cadence
  // preference; the userId + email identify a real (non-anonymous) member of
  // that profile to generate for and email.
  profileId: string;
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
 * boundaries; they only shift forward 7 days once the next Monday passes,
 * so retries on later days of the same week target the same period row.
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
 * Finds paid users due for a report right now: `paidProfileWhere()` (a real
 * subscription in a paid status, or an explicit FreePaidTier grant — same
 * definition `getEntitlements` uses), an effective cadence
 * (ReportPreference.cadence, default "weekly" when no row exists) that
 * isn't "off", and no NarrativeReport row yet for (userId, cadence, the
 * current period's periodStart) — that absence is the entire "due" check,
 * since a claim row is created for every outcome (sent OR
 * skipped-no-activity), not just successful sends. Caps the result at
 * BATCH_SIZE.
 */
async function loadDueCandidates(now: Date): Promise<Candidate[]> {
  const weekly = weeklyPeriod(now);
  const monthly = monthlyPeriod(now);

  const profiles = await prisma.profile.findMany({
    where: paidProfileWhere(),
    select: {
      id: true,
      email: true,
      reportPreference: { select: { cadence: true } },
      // A real member of the profile whose User.id the report generator
      // needs (it keys on userId internally). Ordered oldest-first for
      // stability; an anonymous-only profile has none and is skipped.
      users: {
        where: { isAnonymous: { not: true } },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { id: true, email: true },
      },
    },
  });

  const candidates: Candidate[] = [];
  for (const profile of profiles) {
    const member = profile.users[0];
    if (!member) continue; // paid profile with no non-anonymous, emailable user
    const rawCadence = profile.reportPreference?.cadence ?? "weekly";
    if (rawCadence !== "weekly" && rawCadence !== "monthly") continue; // "off", or unrecognized — skip
    const { periodStart, periodEnd } = rawCadence === "weekly" ? weekly : monthly;
    candidates.push({
      profileId: profile.id,
      userId: member.id,
      // Profile owns the contact address; fall back to the member's login
      // email for any profile predating the email backfill.
      email: profile.email ?? member.email,
      cadence: rawCadence,
      periodStart,
      periodEnd,
    });
  }

  if (candidates.length === 0) return [];

  const alreadyClaimed = await prisma.narrativeReport.findMany({
    where: {
      OR: candidates.map((c) => ({
        profileId: c.profileId,
        cadence: c.cadence,
        periodStart: c.periodStart,
      })),
    },
    select: { profileId: true, cadence: true, periodStart: true },
  });
  const claimedKeys = new Set(
    alreadyClaimed.map((c) => `${c.profileId}|${c.cadence}|${c.periodStart.toISOString()}`),
  );

  return candidates
    .filter((c) => !claimedKeys.has(`${c.profileId}|${c.cadence}|${c.periodStart.toISOString()}`))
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
 * - Generation or send failure: the claim row is deleted so the next
 *   daily tick retries this user instead of losing them silently for the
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
        profileId: candidate.profileId,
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
    const settingsUrl = `${appBase}/you/settings`;
    const dashboardUrl = `${appBase}/you/insights`;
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
      from: getEmailSender(),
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

  // Fail fast on missing config: every candidate would fail identically deep
  // in processCandidate (see reportUnsubscribeUrl's fail-closed behavior),
  // burying a global misconfiguration inside N per-user "failed" outcomes in
  // a 200 response. Surface it as one loud, alertable error instead of a
  // buried log line.
  if (!process.env.REPORT_UNSUBSCRIBE_SECRET) {
    return NextResponse.json({ error: "REPORT_UNSUBSCRIBE_SECRET is not set" }, { status: 500 });
  }

  const started = Date.now();

  let processed = 0;
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let exhaustedBudget = false;

  // Drain the full due backlog in this one daily invocation: each pass
  // re-queries "due" (claim rows from processed users drop out of the
  // result), so the loop ends when a pass comes back empty. Failed users
  // release their claim and would be re-selected immediately — the
  // failedUsers guard defers them to the next daily run instead of
  // hot-looping on a persistent per-user error.
  const failedUsers = new Set<string>();
  while (Date.now() - started < TIME_BUDGET_MS) {
    const candidates = (await loadDueCandidates(new Date())).filter(
      (c) => !failedUsers.has(c.userId),
    );
    if (candidates.length === 0) break;

    for (const candidate of candidates) {
      if (Date.now() - started >= TIME_BUDGET_MS) {
        exhaustedBudget = true;
        break;
      }
      processed += 1;
      const outcome = await processCandidate(candidate);
      if (outcome === "sent") sent += 1;
      else if (outcome === "skipped") skipped += 1;
      else {
        failed += 1;
        failedUsers.add(candidate.userId);
      }
    }
    if (exhaustedBudget) break;
  }

  const swept = await sweepUnreportedUsage(SWEEP_LIMIT);

  console.log(
    `[cron/reports] done processed=${processed} sent=${sent} skipped=${skipped} failed=${failed} swept=${swept} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({
    processed,
    sent,
    skipped,
    failed,
    swept,
    exhaustedBudget,
  });
}

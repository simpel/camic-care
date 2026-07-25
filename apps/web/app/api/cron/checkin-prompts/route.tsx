import { render } from "@react-email/render";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { paidProfileWhere } from "@repo/billing";
import { Prisma, prisma, type ReminderCadence } from "@repo/db";
import { WeeklyCheckinEmail } from "@/emails/weekly-checkin";
import { auth, systemMagicLinkCaptureHeaders } from "@/lib/auth";
import { checkinPromptClickPath } from "@/lib/checkin-prompt";
import { checkinPromptUnsubscribeUrl } from "@/lib/email-unsubscribe";

// One magic-link mint + one Resend send per due user, times up to
// BATCH_SIZE users, comfortably fits inside Vercel's max serverless
// duration on the plans this app targets.
export const maxDuration = 120;

/** Due users loaded per query. Hit once a day (see /vercel.json); a single
 * invocation drains batch after batch until nothing is due or the time
 * budget runs out. Smaller than the reports/reminders batches since each
 * send here also mints a magic-link token first. */
const BATCH_SIZE = 15;

/** Stop starting new users once this much of maxDuration is spent, leaving
 * headroom for the in-flight send to finish. Anything still due is picked
 * up by the next daily run (or a manual `curl` with the bearer secret). */
const TIME_BUDGET_MS = 90_000;

/** Only daily and weekly are sendable cadences; "off" (or an unrecognized
 * value) is skipped. */
type SendableCadence = Extract<ReminderCadence, "daily" | "weekly">;

const SCORES = Array.from({ length: 10 }, (_, i) => i + 1);

type Candidate = {
  // Profile owns the subscription, the prompt claim, the preference, and the
  // mood check-ins; userId + email identify a real member to prompt and email.
  profileId: string;
  userId: string;
  email: string;
  cadence: SendableCadence;
  periodStart: Date;
  periodEnd: Date;
};

type Outcome = "sent" | "skipped" | "failed";

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Monday 00:00 UTC of the ISO week containing `date`. */
function mostRecentMondayUtc(date: Date): Date {
  const day = startOfUtcDay(date);
  const weekday = day.getUTCDay(); // 0 = Sunday ... 6 = Saturday
  const daysSinceMonday = weekday === 0 ? 6 : weekday - 1;
  day.setUTCDate(day.getUTCDate() - daysSinceMonday);
  return day;
}

/**
 * Deterministic *current-day* period for a daily check-in prompt, a pure
 * function of `now`: [today 00:00 UTC, tomorrow 00:00 UTC). Unlike the
 * reports cron (which recaps a *completed* period), a prompt is about the
 * period still in progress — we nudge someone who hasn't checked in *yet
 * today*. Every invocation during the same UTC day computes the same
 * boundaries, so retries target the same claim row.
 */
function dailyPeriod(now: Date): { periodStart: Date; periodEnd: Date } {
  const periodStart = startOfUtcDay(now);
  const periodEnd = new Date(periodStart);
  periodEnd.setUTCDate(periodEnd.getUTCDate() + 1);
  return { periodStart, periodEnd };
}

/**
 * Deterministic *current-week* period, a pure function of `now`: [most
 * recent Monday 00:00 UTC, next Monday 00:00 UTC). Every invocation during
 * the same ISO week computes the same boundaries, so retries on later days
 * of the same week target the same claim row (WeeklyCheckinPrompt is
 * unique on [profileId, periodStart]).
 */
function weeklyPeriod(now: Date): { periodStart: Date; periodEnd: Date } {
  const periodStart = mostRecentMondayUtc(now);
  const periodEnd = new Date(periodStart);
  periodEnd.setUTCDate(periodEnd.getUTCDate() + 7);
  return { periodStart, periodEnd };
}

function periodFor(cadence: SendableCadence, now: Date): { periodStart: Date; periodEnd: Date } {
  return cadence === "daily" ? dailyPeriod(now) : weeklyPeriod(now);
}

/**
 * Finds paid, opted-in users due for a check-in prompt right now:
 * `paidProfileWhere()` (the same paid gate the reports cron applies), an
 * enabled WeeklyCheckinPreference with a sendable cadence, no
 * WeeklyCheckinPrompt claim row yet for (profileId, that cadence's current
 * periodStart), and no MoodCheckin already logged in the current period —
 * an interactive prompt for someone who already checked in is pointless.
 * Caps at BATCH_SIZE.
 */
async function loadDueCandidates(now: Date): Promise<Candidate[]> {
  const profiles = await prisma.profile.findMany({
    where: paidProfileWhere(),
    select: {
      id: true,
      email: true,
      weeklyCheckinPreference: { select: { enabled: true, cadence: true } },
      // A real member of the profile (for its User.id); anonymous-only
      // profiles have none and are skipped.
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
    const pref = profile.weeklyCheckinPreference;
    if (!pref?.enabled) continue; // default-off, or explicitly disabled
    if (pref.cadence !== "daily" && pref.cadence !== "weekly") continue; // "off"/unknown
    const { periodStart, periodEnd } = periodFor(pref.cadence, now);
    candidates.push({
      profileId: profile.id,
      userId: member.id,
      email: profile.email ?? member.email,
      cadence: pref.cadence,
      periodStart,
      periodEnd,
    });
  }

  if (candidates.length === 0) return [];

  // Drop anyone who already has a claim row for their period (idempotency
  // anti-join) OR who already checked in during their period (pointless
  // prompt). Candidates can have different periodStart values in the same
  // batch (mixed daily/weekly cadences), so both queries key on
  // (profileId, periodStart) per candidate rather than a single shared
  // periodStart.
  const [alreadyClaimed, checkedIn] = await Promise.all([
    prisma.weeklyCheckinPrompt.findMany({
      where: {
        OR: candidates.map((c) => ({ profileId: c.profileId, periodStart: c.periodStart })),
      },
      select: { profileId: true, periodStart: true },
    }),
    prisma.moodCheckin.findMany({
      where: {
        OR: candidates.map((c) => ({
          profileId: c.profileId,
          createdAt: { gte: c.periodStart, lt: c.periodEnd },
        })),
      },
      select: { profileId: true },
    }),
  ]);

  const claimedKeys = new Set(
    alreadyClaimed.map((c) => `${c.profileId}|${c.periodStart.toISOString()}`),
  );
  const checkedInProfiles = new Set(checkedIn.map((c) => c.profileId));

  return candidates
    .filter(
      (c) =>
        !claimedKeys.has(`${c.profileId}|${c.periodStart.toISOString()}`) &&
        !checkedInProfiles.has(c.profileId),
    )
    .slice(0, BATCH_SIZE);
}

function periodLabel(cadence: SendableCadence): string {
  return cadence === "daily" ? "today" : "this week";
}

function subjectFor(cadence: SendableCadence): string {
  return cadence === "daily" ? "How are you feeling today?" : "How are you feeling this week?";
}

/**
 * Mints a real Better Auth magic-link token for `email` without emailing
 * Better Auth's own boilerplate — the token is captured server-side via
 * `systemMagicLinkCaptureHeaders` (see apps/web/lib/auth.ts) so this route
 * can build its own 10 score-specific verify links instead.
 */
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

/**
 * Processes one due user: claim -> mint -> send -> finalize. The claim
 * (`WeeklyCheckinPrompt.create`) happens first and is what makes this safe
 * under overlapping/retried cron runs — a unique-constraint hit (P2002 on
 * [profileId, periodStart]) means another invocation already owns this
 * profile's prompt for this period, so this call backs off rather than
 * double-sending.
 *
 * On any failure the claim row is deleted so the next daily tick retries
 * this user (a crash mid-send is indistinguishable from one that never
 * started, so retrying is the safe default).
 */
async function processCandidate(candidate: Candidate): Promise<Outcome> {
  let claim: { id: string };
  try {
    claim = await prisma.weeklyCheckinPrompt.create({
      data: { profileId: candidate.profileId, periodStart: candidate.periodStart, periodEnd: candidate.periodEnd },
      select: { id: true },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return "skipped";
    }
    throw err;
  }

  try {
    const unsubscribeUrl = checkinPromptUnsubscribeUrl(candidate.userId);
    if (!unsubscribeUrl) {
      // Fail closed: never send without a working one-click unsubscribe link.
      throw new Error("REPORT_UNSUBSCRIBE_SECRET is not set");
    }

    const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const settingsUrl = `${appBase}/you/settings`;

    const magicLinkToken = await mintMagicLinkToken(candidate.email);

    const scoreUrls: Record<number, string> = {};
    for (const score of SCORES) {
      const callbackPath = checkinPromptClickPath(claim.id, score);
      if (!callbackPath) {
        throw new Error("REPORT_UNSUBSCRIBE_SECRET is not set");
      }
      scoreUrls[score] =
        `${appBase}/api/auth/magic-link/verify?token=${encodeURIComponent(magicLinkToken)}` +
        `&callbackURL=${encodeURIComponent(callbackPath)}`;
    }

    const html = await render(
      <WeeklyCheckinEmail
        periodLabel={periodLabel(candidate.cadence)}
        scoreUrls={scoreUrls}
        settingsUrl={settingsUrl}
        unsubscribeUrl={unsubscribeUrl}
      />,
    );

    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: process.env.EMAIL_FROM ?? "onboarding@resend.dev",
      to: candidate.email,
      subject: subjectFor(candidate.cadence),
      html,
      headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
    });

    await prisma.weeklyCheckinPrompt.update({
      where: { id: claim.id },
      data: { sentAt: new Date() },
    });

    return "sent";
  } catch (err) {
    console.error(
      `[cron/checkin-prompts] failed for user ${candidate.userId} (${candidate.cadence}, ${candidate.periodStart.toISOString()})`,
      err,
    );
    await prisma.weeklyCheckinPrompt.delete({ where: { id: claim.id } }).catch((deleteErr) => {
      console.error(`[cron/checkin-prompts] failed to release claim ${claim.id} for retry`, deleteErr);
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
  // in processCandidate (see checkinPromptUnsubscribeUrl's fail-closed
  // behavior), burying a global misconfiguration inside N per-user "failed"
  // outcomes in a 200 response. Surface it as one loud, alertable error
  // instead of a buried log line.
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

  console.log(
    `[cron/checkin-prompts] done processed=${processed} sent=${sent} skipped=${skipped} failed=${failed} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({ processed, sent, skipped, failed, exhaustedBudget });
}

import { render } from "react-email";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import {
  buildSessionContextBrief,
  generateSessionInviteCopy,
  type SessionInviteCopy,
} from "@repo/ai/chat";
import { paidProfileWhere, UsageLimitError } from "@repo/billing";
import { Prisma, prisma } from "@repo/db";
import { formatTagPhrase } from "@repo/db/constants";
import { SessionInviteEmail } from "@repo/ui/emails/session-invite";
import { auth, systemMagicLinkCaptureHeaders } from "@/lib/auth";
import { sessionInviteClickPath } from "@/lib/session-invite";
import { sessionInviteUnsubscribeUrl } from "@/lib/email-unsubscribe";
import { CONTACT_EMAIL } from "@/lib/contact-email";
import { getEmailSender } from "@/lib/email-sender";
import { detectPattern, type DetectedPattern } from "@/src/features/api/cron/session-invites/detect";
import { resolveInviteTechnique } from "@/src/features/api/cron/session-invites/resolve-technique";

// One `runGenerateObject` call (the "session_invite" feature) plus a magic-
// link mint and one Resend send per due user, times up to BATCH_SIZE users
// — the LLM call is what pushes this closer to the reports cron's duration
// than the checkin-prompts cron's (which mints a magic link but never
// calls a model).
export const maxDuration = 180;

/** Due users loaded per query. Hit once a day (see vercel.json, after
 * checkin-prompts so rule 6 below sees today's check-in-email sends), so a
 * single invocation drains batch after batch until nothing is due or the
 * time budget runs out. */
const BATCH_SIZE = 10;

/** Stop starting new users once this much of maxDuration is spent, leaving
 * headroom for the in-flight send + the usage sweep to finish. Anything
 * still due is picked up by the next daily run (or a manual `curl` with
 * the bearer secret). */
const TIME_BUDGET_MS = 140_000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** How far back a session invite counts as "recent enough to still be
 * pacing" — a user who was just invited shouldn't be invited again the
 * next day just because a new pattern crosses the bar; the product is
 * meant to feel like an occasional, earned nudge, not a drip campaign. */
const INVITE_COOLDOWN_DAYS = 14;

/** Someone already engaging with a session doesn't need a nudge into one —
 * a ChatThread touched this recently is itself a stronger signal than
 * anything a check-in pattern could add. */
const RECENT_SESSION_SKIP_DAYS = 7;

/** How far back check-ins are read to run the pure-code detectors — same
 * 90-day window `generateReportContent`/`generateSessionInviteCopy` read
 * for their own grounding stats. */
const DETECTION_WINDOW_DAYS = 90;

/** Prose expansions for the few tags whose de-slugged form still reads like
 * a label rather than a phrase ("social" → "social connection"). Everything
 * else — including every tag from a user's own generated vocabulary, which
 * is most of them — falls through to `formatTagPhrase`. */
const TAG_LABELS: Record<string, string> = {
  social: "social connection",
};

type Candidate = {
  // Profile owns the subscription, the invite claim, the preference, and
  // the mood check-ins; userId + email identify a real member to email.
  profileId: string;
  userId: string;
  email: string;
  periodStart: Date;
  pattern: DetectedPattern;
};

type Outcome = "sent" | "skipped" | "failed";

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * Deterministic fallback copy for when `generateSessionInviteCopy` fails
 * for a reason other than the user being out of tokens (see
 * `processCandidate`) — a model hiccup shouldn't cost the user their
 * nudge, so the send still goes out, just with template copy and
 * `llmGenerated: false` on the record.
 */
function fallbackCopyFor(pattern: DetectedPattern): SessionInviteCopy {
  if (pattern.kind === "early_warning") {
    return {
      subject: "A quick thought, based on your check-ins",
      emailBody:
        "Your mood check-ins this past week have averaged lower than the week before. It " +
        "might be a good time to consider reaching out for support — starting a session here " +
        "is one option, whenever you're ready.",
      sessionOpener:
        "I noticed your check-ins dipped a bit this past week. I'm here if you'd like to " +
        "talk through what's been going on.",
    };
  }
  const tagLabel = TAG_LABELS[pattern.tag] ?? formatTagPhrase(pattern.tag);
  return {
    subject: "A pattern worth a look",
    emailBody:
      `Your check-ins mentioning ${tagLabel} have averaged a bit lower than your check-ins ` +
      "overall. It might be worth exploring — starting a session here is one option, " +
      "whenever you're ready.",
    sessionOpener:
      `I noticed check-ins mentioning ${tagLabel} have tended to run a bit lower for you. ` +
      "I'm here if you'd like to talk it through.",
  };
}

/**
 * Finds paid, opted-in users eligible for a session invite right now,
 * cheapest check first so an excluded profile never pays for a per-profile
 * MoodCheckin read:
 *
 * 1. `paidProfileWhere()` (never re-derive "paid" from `Subscription`
 *    alone, or FreePaidTier grants get missed).
 * 2. `sessionInvitePreference.enabled`.
 * 3. No `SessionInvite` claim row yet for (profileId, today's periodStart)
 *    — today's idempotency anti-join.
 * 4. No `SessionInvite.sentAt` within `INVITE_COOLDOWN_DAYS`.
 * 5. No `ChatThread.updatedAt` within `RECENT_SESSION_SKIP_DAYS`.
 * 6. No `CheckinPrompt.sentAt` today — the check-in email always
 *    wins a same-day tie. It's the lower-friction ask, and it's also what
 *    feeds the very data a session invite is derived from, so losing here
 *    means "skip today, try again tomorrow", never "lose the pattern" —
 *    the pattern (if still real) will still be there once the next
 *    check-in email either lands or is itself skipped for the same reason.
 *
 * Only past all five of those does step 7 run: load that profile's
 * MoodCheckin rows over `DETECTION_WINDOW_DAYS` and run `detectPattern` —
 * the one read this function was designed to avoid paying for on anyone
 * who didn't need it. Stops once `BATCH_SIZE` patterns have been found,
 * since finding more than a batch's worth of eligible users in one pass
 * doesn't help this invocation send any more of them.
 */
async function loadDueCandidates(now: Date): Promise<Candidate[]> {
  const periodStart = startOfUtcDay(now);
  const todayEnd = new Date(periodStart.getTime() + DAY_MS);

  const profiles = await prisma.profile.findMany({
    where: {
      ...paidProfileWhere(),
      sessionInvitePreference: { enabled: true },
    },
    select: {
      id: true,
      email: true,
      // The profile's User.id, needed downstream.
      users: {
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { id: true, email: true },
      },
    },
  });

  const bases: Omit<Candidate, "pattern">[] = [];
  for (const profile of profiles) {
    const member = profile.users[0];
    if (!member) continue; // paid profile with no non-anonymous, emailable user
    bases.push({
      profileId: profile.id,
      userId: member.id,
      email: profile.email ?? member.email,
      periodStart,
    });
  }
  if (bases.length === 0) return [];

  const profileIds = bases.map((c) => c.profileId);

  const [claimedToday, recentInvites, recentThreads, checkinEmailToday] = await Promise.all([
    prisma.sessionInvite.findMany({
      where: { profileId: { in: profileIds }, periodStart },
      select: { profileId: true },
    }),
    prisma.sessionInvite.findMany({
      where: {
        profileId: { in: profileIds },
        sentAt: { gte: new Date(now.getTime() - INVITE_COOLDOWN_DAYS * DAY_MS) },
      },
      select: { profileId: true },
    }),
    prisma.chatThread.findMany({
      where: {
        profileId: { in: profileIds },
        updatedAt: { gte: new Date(now.getTime() - RECENT_SESSION_SKIP_DAYS * DAY_MS) },
      },
      select: { profileId: true },
    }),
    prisma.checkinPrompt.findMany({
      where: {
        profileId: { in: profileIds },
        sentAt: { gte: periodStart, lt: todayEnd },
      },
      select: { profileId: true },
    }),
  ]);

  const excluded = new Set([
    ...claimedToday.map((c) => c.profileId),
    ...recentInvites.map((c) => c.profileId),
    ...recentThreads.map((c) => c.profileId),
    ...checkinEmailToday.map((c) => c.profileId),
  ]);

  const cheaplyEligible = bases.filter((c) => !excluded.has(c.profileId));

  // Step 7 — the per-profile read this whole function is structured to
  // gate behind steps 1-6. Sequential (not Promise.all) so the loop can
  // stop the moment BATCH_SIZE patterns are found instead of always
  // reading every eligible profile's check-ins.
  const since = new Date(now.getTime() - DETECTION_WINDOW_DAYS * DAY_MS);
  const withPattern: Candidate[] = [];
  for (const candidate of cheaplyEligible) {
    if (withPattern.length >= BATCH_SIZE) break;
    const checkins = await prisma.moodCheckin.findMany({
      where: { profileId: candidate.profileId, createdAt: { gte: since } },
      orderBy: { createdAt: "asc" },
      select: { rating: true, tags: true, createdAt: true },
    });
    const pattern = detectPattern(checkins);
    if (pattern) withPattern.push({ ...candidate, pattern });
  }

  return withPattern;
}

/**
 * Mints a real Better Auth magic-link token for `email` without emailing
 * Better Auth's own boilerplate — the token is captured server-side via
 * `systemMagicLinkCaptureHeaders` (see apps/web/lib/auth.ts), exactly like
 * the check-in prompts cron (apps/web/app/api/cron/checkin-prompts/
 * route.tsx), so this route can build its own signed click link instead.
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
 * Processes one eligible user: claim -> generate -> send -> finalize.
 *
 * The claim (`SessionInvite.create`) happens first, with a placeholder
 * empty `sessionOpener` filled in once real copy exists — a P2002 hit on
 * [profileId, periodStart] means another invocation already claimed this
 * profile's invite for today, so this call backs off rather than
 * double-sending.
 *
 * Failure handling then splits on *why* the LLM call failed, not just
 * that it failed:
 * - `UsageLimitError` (the user is paid but out of included tokens, and
 *   hasn't opted into overage) releases the claim and skips entirely —
 *   inviting someone into a session they cannot actually have would be a
 *   worse dead end than the one this whole feature exists to fix (an
 *   ungated "start a session" CTA with nowhere useful to land).
 * - Any other LLM failure falls back to deterministic per-kind template
 *   copy (`fallbackCopyFor`) and sends anyway, recording
 *   `llmGenerated: false` — a model hiccup shouldn't cost the user their
 *   nudge the way running out of tokens legitimately should.
 * - A send/render failure after that (Resend, missing config) deletes the
 *   claim so the next daily tick retries this user, same convention as
 *   the other crons: a crash mid-send is indistinguishable from one that
 *   never started, so retrying is the safe default.
 */
async function processCandidate(candidate: Candidate): Promise<Outcome> {
  // Pure-code technique match (never an LLM call, see resolve-technique.ts)
  // for the pattern this invite is grounded in — read-only, so resolving it
  // before the claim exists costs nothing on a P2002 race below. Null just
  // means the click route falls back to the old ?invite= main-thread
  // greeting instead of guessing a technique.
  const technique = await resolveInviteTechnique(candidate.pattern);

  let claim: { id: string };
  try {
    claim = await prisma.sessionInvite.create({
      data: {
        profileId: candidate.profileId,
        periodStart: candidate.periodStart,
        kind: candidate.pattern.kind,
        techniqueId: technique?.id ?? null,
        sessionOpener: "", // placeholder, filled in below once real copy exists
      },
      select: { id: true },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return "skipped";
    }
    throw err;
  }

  let copy: SessionInviteCopy;
  let llmGenerated = true;
  try {
    copy = await generateSessionInviteCopy(candidate.userId, candidate.pattern);
  } catch (err) {
    if (err instanceof UsageLimitError) {
      await prisma.sessionInvite.delete({ where: { id: claim.id } }).catch((deleteErr) => {
        console.error(`[cron/session-invites] failed to release claim ${claim.id} after UsageLimitError`, deleteErr);
      });
      return "skipped";
    }
    console.error(`[cron/session-invites] LLM copy generation failed for user ${candidate.userId}, using fallback copy`, err);
    copy = fallbackCopyFor(candidate.pattern);
    llmGenerated = false;
  }

  // The session context brief for the session this invite opens, composed
  // here at *send* time — pinned to the moment the pattern was detected, the
  // same reason `sessionOpener` is stored rather than generated on the click
  // (a click is a redirect; it must not wait on a model call).
  //
  // A second call per candidate, and deliberately not folded into
  // `generateSessionInviteCopy`: that one is walled off from transcript
  // content on purpose (see its `GroundingData` — pattern enum and mood
  // numbers only, no corpus, no notes), and this one reads the main thread.
  //
  // Skipped entirely when no technique matched: an unmatched invite lands on
  // the `?invite=` main-thread greeting and never opens a session, so there'd
  // be nothing to read the brief. Swallows everything, `UsageLimitError`
  // included — unlike the copy above, a missing brief costs the recipient
  // nothing they'd notice, so it must never cost them the invite.
  let contextBrief: { brief: string; topicAt: Date } | null = null;
  if (technique) {
    try {
      contextBrief = await buildSessionContextBrief({
        userId: candidate.userId,
        techniqueId: technique.id,
      });
    } catch (err) {
      console.error(
        `[cron/session-invites] context brief failed for user ${candidate.userId}; sending without one`,
        err,
      );
    }
  }

  try {
    const unsubscribeUrl = sessionInviteUnsubscribeUrl(candidate.userId);
    if (!unsubscribeUrl) {
      // Fail closed: never send without a working one-click unsubscribe link.
      throw new Error("REPORT_UNSUBSCRIBE_SECRET is not set");
    }

    const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030").replace(/\/$/, "");
    const settingsUrl = `${appBase}/profile/settings`;

    const clickPath = sessionInviteClickPath(claim.id);
    if (!clickPath) {
      throw new Error("REPORT_UNSUBSCRIBE_SECRET is not set");
    }

    const magicLinkToken = await mintMagicLinkToken(candidate.email);
    const ctaUrl =
      `${appBase}/api/auth/magic-link/verify?token=${encodeURIComponent(magicLinkToken)}` +
      `&callbackURL=${encodeURIComponent(clickPath)}`;

    const html = await render(
      <SessionInviteEmail
        emailBody={copy.emailBody}
        ctaUrl={ctaUrl}
        settingsUrl={settingsUrl}
        unsubscribeUrl={unsubscribeUrl}
      />,
    );

    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: getEmailSender(),
      replyTo: CONTACT_EMAIL,
      to: candidate.email,
      subject: copy.subject,
      html,
      headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
    });

    await prisma.sessionInvite.update({
      where: { id: claim.id },
      data: {
        sessionOpener: copy.sessionOpener,
        llmGenerated,
        sentAt: new Date(),
        ...(contextBrief
          ? { contextBrief: contextBrief.brief, contextBriefTopicAt: contextBrief.topicAt }
          : {}),
      },
    });

    return "sent";
  } catch (err) {
    console.error(
      `[cron/session-invites] failed for user ${candidate.userId} (${candidate.pattern.kind}, ${candidate.periodStart.toISOString()})`,
      err,
    );
    await prisma.sessionInvite.delete({ where: { id: claim.id } }).catch((deleteErr) => {
      console.error(`[cron/session-invites] failed to release claim ${claim.id} for retry`, deleteErr);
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
  // in processCandidate (see sessionInviteUnsubscribeUrl's fail-closed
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
  // result), so the loop ends when a pass comes back empty. Anyone who
  // didn't result in "sent" this pass — released (UsageLimitError),
  // P2002-skipped, or failed — is guarded against immediate re-selection
  // in the same invocation via excludedUsers; a released claim in
  // particular would otherwise reappear in the very next pass and hot-loop
  // on the same UsageLimitError. Deferred to the next daily run instead.
  const excludedUsers = new Set<string>();
  while (Date.now() - started < TIME_BUDGET_MS) {
    const candidates = (await loadDueCandidates(new Date())).filter(
      (c) => !excludedUsers.has(c.userId),
    );
    if (candidates.length === 0) break;

    for (const candidate of candidates) {
      if (Date.now() - started >= TIME_BUDGET_MS) {
        exhaustedBudget = true;
        break;
      }
      processed += 1;
      const outcome = await processCandidate(candidate);
      if (outcome === "sent") {
        sent += 1;
      } else {
        if (outcome === "skipped") skipped += 1;
        else failed += 1;
        excludedUsers.add(candidate.userId);
      }
    }
    if (exhaustedBudget) break;
  }

  console.log(
    `[cron/session-invites] done processed=${processed} sent=${sent} skipped=${skipped} failed=${failed} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({
    processed,
    sent,
    skipped,
    failed,
    exhaustedBudget,
  });
}

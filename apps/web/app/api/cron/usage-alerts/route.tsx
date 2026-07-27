import { render } from "@react-email/render";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getEntitlements, paidProfileWhere } from "@repo/billing";
import { formatCents, formatUsageUsd } from "@repo/billing/plans";
import { Prisma, prisma } from "@repo/db";
import { UsageAlertEmail } from "@/emails/usage-alert";
import { getEmailSender } from "@/lib/email-sender";
import { pendingAlertKinds, type AlertKind } from "./thresholds";

// No model call and no magic link — one entitlements read plus at most one
// Resend send per due profile, so this is the cheapest of the crons.
export const maxDuration = 120;

/** Profiles examined per pass. Hit once a day, so one invocation drains pass
 * after pass until nothing is due or the time budget runs out. */
const BATCH_SIZE = 25;

/** Stop starting new profiles once this much of maxDuration is spent, leaving
 * headroom for the in-flight send to finish. Anything still due is picked up
 * by the next daily run. */
const TIME_BUDGET_MS = 90_000;

type Outcome = "sent" | "skipped" | "failed";

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Loads paid profiles and asks `getEntitlements` what each has spent.
 *
 * Deliberately one entitlements call per profile rather than a bulk aggregate:
 * the period window, the comped-grant fallback, the chosen spend limit and the
 * usage sum all already live there, and a second implementation of that logic
 * is exactly how an alert starts disagreeing with the gate it's warning about.
 * The cost is a handful of indexed reads per subscriber, once a day.
 */
async function loadDueProfiles(): Promise<
  {
    profileId: string;
    userId: string;
    email: string;
    periodStart: Date;
    periodEnd: Date;
    kinds: AlertKind[];
    usedMicroUsd: number;
    includedMicroUsd: number;
    usageCapMicroUsd: number | null;
    overageCapCents: number | null;
    maxPeriodChargeCents: number;
    canEnableExtraUsage: boolean;
  }[]
> {
  const profiles = await prisma.profile.findMany({
    where: {
      ...paidProfileWhere(),
      // A profile with no login has no mailbox to send to.
      users: { some: { email: { not: "" } } },
    },
    select: {
      id: true,
      subscription: { select: { id: true } },
      users: {
        where: { email: { not: "" } },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { id: true, email: true },
      },
    },
    take: BATCH_SIZE * 4,
  });

  const due = [];
  for (const profile of profiles) {
    const user = profile.users[0];
    if (!user) continue;

    const entitlements = await getEntitlements(user.id);
    if (!entitlements.paid || !entitlements.periodStart || !entitlements.periodEnd) continue;

    const alreadySent = await prisma.usageAlert.findMany({
      where: { profileId: profile.id, periodStart: entitlements.periodStart },
      select: { kind: true },
    });

    const kinds = pendingAlertKinds({
      usedMicroUsd: entitlements.usedUsageMicroUsd,
      includedMicroUsd: entitlements.includedUsageMicroUsd,
      capMicroUsd: entitlements.usageCapMicroUsd,
      alreadySent: alreadySent.map((row) => row.kind as AlertKind),
    });
    if (kinds.length === 0) continue;

    due.push({
      profileId: profile.id,
      userId: user.id,
      email: user.email,
      periodStart: entitlements.periodStart,
      periodEnd: entitlements.periodEnd,
      kinds,
      usedMicroUsd: entitlements.usedUsageMicroUsd,
      includedMicroUsd: entitlements.includedUsageMicroUsd,
      usageCapMicroUsd: entitlements.usageCapMicroUsd,
      overageCapCents: entitlements.overageCapCents,
      maxPeriodChargeCents: entitlements.maxPeriodChargeCents,
      // A comped grant has no subscription to bill against, so "turn on extra
      // usage" is advice it can't follow.
      canEnableExtraUsage: profile.subscription !== null,
    });
    if (due.length >= BATCH_SIZE) break;
  }

  return due;
}

/**
 * Claims and sends one profile's alert.
 *
 * The claim rows go in first, all of them: the kind being sent *and* any lower
 * threshold that's also due (see `pendingAlertKinds`), so an overtaken warning
 * never surfaces days later. A P2002 on [profileId, periodStart, kind] means a
 * concurrent invocation already claimed it, and this call backs off rather
 * than double-sending. A send failure deletes the claims so the next daily
 * tick retries — same convention as the other crons, since a crash mid-send is
 * indistinguishable from one that never started.
 */
async function processProfile(profile: Awaited<ReturnType<typeof loadDueProfiles>>[number]): Promise<Outcome> {
  const [kind, ...alsoHandled] = profile.kinds;
  if (!kind) return "skipped";

  const claimIds: string[] = [];
  try {
    for (const claimKind of [kind, ...alsoHandled]) {
      const claim = await prisma.usageAlert.create({
        data: { profileId: profile.profileId, periodStart: profile.periodStart, kind: claimKind },
        select: { id: true },
      });
      claimIds.push(claim.id);
    }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      // Another pass got here first. Release only what this call created, so
      // the winner's claims stay intact.
      await prisma.usageAlert
        .deleteMany({ where: { id: { in: claimIds } } })
        .catch(() => {});
      return "skipped";
    }
    throw err;
  }

  try {
    const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

    const html = await render(
      <UsageAlertEmail
        kind={kind}
        usedLabel={formatUsageUsd(profile.usedMicroUsd)}
        includedLabel={formatUsageUsd(profile.includedMicroUsd)}
        usageCapLabel={
          profile.usageCapMicroUsd === null ? undefined : formatUsageUsd(profile.usageCapMicroUsd)
        }
        capChoiceLabel={
          profile.overageCapCents === null ? undefined : formatCents(profile.overageCapCents)
        }
        maxChargeLabel={
          profile.usageCapMicroUsd === null ? undefined : formatCents(profile.maxPeriodChargeCents)
        }
        periodEndLabel={formatDate(profile.periodEnd)}
        canEnableExtraUsage={profile.canEnableExtraUsage}
        billingUrl={`${appBase}/you/billing`}
        settingsUrl={`${appBase}/you/settings`}
      />,
    );

    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: getEmailSender(),
      to: profile.email,
      subject:
        kind === "cap"
          ? "You're near your extra-usage limit"
          : "You're near this period's AI usage",
      html,
    });

    return "sent";
  } catch (err) {
    console.error(
      `[cron/usage-alerts] failed for user ${profile.userId} (${kind}, ${profile.periodStart.toISOString()})`,
      err,
    );
    await prisma.usageAlert.deleteMany({ where: { id: { in: claimIds } } }).catch((deleteErr) => {
      console.error(`[cron/usage-alerts] failed to release claims for retry`, deleteErr);
    });
    return "failed";
  }
}

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never read as "no auth
  // required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();

  let processed = 0;
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let exhaustedBudget = false;

  // Each pass re-queries "due" (claim rows from processed profiles drop out),
  // so the loop ends when a pass comes back empty. A profile that didn't send
  // is excluded from later passes in this same invocation, so a failure can't
  // hot-loop on the same row.
  const excluded = new Set<string>();
  while (Date.now() - started < TIME_BUDGET_MS) {
    const dueProfiles = (await loadDueProfiles()).filter((p) => !excluded.has(p.profileId));
    if (dueProfiles.length === 0) break;

    for (const profile of dueProfiles) {
      if (Date.now() - started >= TIME_BUDGET_MS) {
        exhaustedBudget = true;
        break;
      }
      processed += 1;
      const outcome = await processProfile(profile);
      if (outcome === "sent") {
        sent += 1;
      } else {
        if (outcome === "skipped") skipped += 1;
        else failed += 1;
        excluded.add(profile.profileId);
      }
    }
    if (exhaustedBudget) break;
  }

  console.log(
    `[cron/usage-alerts] done processed=${processed} sent=${sent} skipped=${skipped} failed=${failed} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({ processed, sent, skipped, failed, exhaustedBudget });
}

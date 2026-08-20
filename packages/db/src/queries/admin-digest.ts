import { prisma } from "../index";

/** Stripe subscription statuses counted as "currently paying" for MRR — an
 * active period or one that's currently in its trial, both of which bill at
 * period end unless cancelled. Anything else (canceled, incomplete, past_due,
 * unpaid) contributes nothing to MRR. */
const BILLING_STATUSES = ["active", "trialing"];

export type AdminDigestWindowMetrics = {
  newSignups: number;
  waitlistSignups: number;
  logins: number;
  sessionsStarted: number;
  activatedInviteCodes: number;
  /** Turns where the crisis backstop had to append hotline resources because
   * the model ignored CRISIS_SYSTEM_DIRECTIVE (`CrisisSignalEvent`
   * `complianceFailed`). The user's reply was correct either way — both the
   * stream transform and the persistence-side patch see to that — so this
   * isn't an incident. It's the one number that says whether the prompt is
   * still doing its job, and it used to be recorded nowhere. */
  crisisComplianceFailures: number;
};

export type AdminDigestSnapshot = {
  totalUsers: number;
  activeSubscriptions: number;
  mrrCents: number;
};

/** The most recently logged digest run, or null on the very first run —
 * callers treat that as "no prior baseline" (report every current total,
 * start the activity window at `now - 24h`). */
export async function getLastAdminDigestLog() {
  return prisma.adminDigestLog.findFirst({ orderBy: { windowEnd: "desc" } });
}

/** Count of new activity between `windowStart` (inclusive) and `windowEnd`
 * (exclusive) — the "what happened" half of the digest. */
export async function getAdminDigestWindowMetrics(
  windowStart: Date,
  windowEnd: Date,
): Promise<AdminDigestWindowMetrics> {
  const createdInWindow = { gte: windowStart, lt: windowEnd };

  const [
    newSignups,
    waitlistSignups,
    logins,
    sessionsStarted,
    activatedInviteCodes,
    crisisComplianceFailures,
  ] = await Promise.all([
    prisma.user.count({ where: { createdAt: createdInWindow } }),
    prisma.waitlistEntry.count({ where: { createdAt: createdInWindow } }),
    prisma.session.count({ where: { createdAt: createdInWindow } }),
    prisma.chatThread.count({ where: { createdAt: createdInWindow } }),
    prisma.inviteCode.count({
      where: { consumedAt: createdInWindow },
    }),
    prisma.crisisSignalEvent.count({
      where: { createdAt: createdInWindow, complianceFailed: true },
    }),
  ]);

  return {
    newSignups,
    waitlistSignups,
    logins,
    sessionsStarted,
    activatedInviteCodes,
    crisisComplianceFailures,
  };
}

/** Point-in-time totals — the "where things stand" half of the digest,
 * diffed by the caller against the previous log row to find what changed. */
export async function getAdminDigestSnapshot(basePriceUsdCents: number): Promise<AdminDigestSnapshot> {
  const [totalUsers, activeSubscriptions] = await Promise.all([
    prisma.user.count(),
    prisma.subscription.count({ where: { status: { in: BILLING_STATUSES } } }),
  ]);

  return {
    totalUsers,
    activeSubscriptions,
    mrrCents: activeSubscriptions * basePriceUsdCents,
  };
}

export type CreateAdminDigestLogInput = AdminDigestSnapshot & {
  windowStart: Date;
  windowEnd: Date;
  emailSentAt: Date | null;
};

export async function createAdminDigestLog(input: CreateAdminDigestLogInput): Promise<void> {
  await prisma.adminDigestLog.create({ data: input });
}

import { prisma } from "../index";

/**
 * Translate a Better Auth `User.id` into its durable `Profile.id`.
 *
 * All user-owned data hangs off `Profile`, not `User` (see
 * docs/decisions/profile-vs-user.md), but callers still speak in terms of the
 * session's `userId`. This is the single boundary that maps one to the other,
 * so the query layer can keep its `userId`-shaped public signatures while
 * every read/write is scoped by `profileId` underneath.
 *
 * Throws when the user doesn't exist: a caller holding a `userId` whose row is
 * gone is an auth/data-integrity bug, not a normal "no rows" outcome, and
 * silently returning empty would hide it.
 */
export async function resolveProfileId(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { profileId: true },
  });
  if (!user) {
    throw new Error(`resolveProfileId: no user found for id "${userId}"`);
  }
  return user.profileId;
}

/** Emails of every `User` with `role === "admin"` — the CMS admin set (see
 * `apps/web/lib/require-admin.ts`), reused as the recipient list for internal
 * admin-notification emails (e.g. new waitlist signups). */
export async function getAdminEmails(): Promise<string[]> {
  const admins = await prisma.user.findMany({
    where: { role: "admin" },
    select: { email: true },
  });
  return admins.map((admin) => admin.email);
}

/** How often the passive progress-report email goes out. Mirrors
 * ReportPreference.cadence (a String column) plus an explicit "off". */
export type ReportCadenceChoice = "weekly" | "monthly" | "off";

/** Check-in email choice offered at onboarding: "off" disables it, "daily"/
 * "weekly" opt in at that cadence. Maps onto CheckinEmailPreference's
 * `enabled` + `cadence` pair. */
export type CheckinCadenceChoice = "off" | "daily" | "weekly";

/** The notification cadences a brand-new profile starts on. Progress reports
 * are on weekly (passive, and the thing that makes the app show up again);
 * check-in emails start off, since an unsolicited "how are you feeling?" from
 * a product someone signed up for an hour ago is the wrong first impression.
 * Both are changeable at /profile/settings. */
const DEFAULT_REPORT_CADENCE: ReportCadenceChoice = "weekly";
const DEFAULT_CHECKIN_CADENCE: CheckinCadenceChoice = "off";

/**
 * Give a newly created profile its notification-preference rows.
 *
 * This used to be the tail of `completeOnboarding`, which ran from an
 * onboarding form that nothing linked to anymore — so in practice new
 * profiles were getting no preference rows at all. Onboarding is now the
 * intake conversation in the main thread (@repo/ai's intake prompt), which
 * has no business asking about email cadence, so the defaults are seeded at
 * profile creation instead (apps/web/lib/auth.ts) and left to
 * /profile/settings to change.
 *
 * Idempotent — upserts, so a retried signup hook can't fail on a second run,
 * and it never overwrites a cadence someone has already chosen.
 */
export async function seedProfileDefaults(profileId: string): Promise<void> {
  await prisma.$transaction([
    prisma.reportPreference.upsert({
      where: { profileId },
      create: { profileId, cadence: DEFAULT_REPORT_CADENCE },
      update: {},
    }),
    prisma.checkinEmailPreference.upsert({
      where: { profileId },
      create: {
        profileId,
        enabled: DEFAULT_CHECKIN_CADENCE !== "off",
        cadence: "weekly",
      },
      update: {},
    }),
    prisma.feedbackPreference.upsert({
      where: { profileId },
      create: {
        profileId,
        shareData: true,
      },
      update: {},
    }),
  ]);
}

/**
 * Fetch a profile's subscription row with its associated tier.
 */
export async function getSubscriptionWithTier(userId: string) {
  const profileId = await resolveProfileId(userId);
  return prisma.subscription.findUnique({
    where: { profileId },
    include: { tier: true },
  });
}


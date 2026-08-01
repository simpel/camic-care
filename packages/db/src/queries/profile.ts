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

export type OnboardingState = {
  /** True once the two-step on-site onboarding has been completed. */
  onboarded: boolean;
  /** Prefill for the name step — the profile's stored name, falling back to
   * the login's own name (a social provider gives us one up front). */
  name: string | null;
  /** The contact email the profile will receive mail at (from the login). */
  email: string | null;
};

/** Read the session user's profile-level onboarding state, for the gate in
 * the /you layout and to prefill the onboarding form. */
export async function getOnboardingState(userId: string): Promise<OnboardingState> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      profile: { select: { onboardedAt: true, name: true, email: true } },
    },
  });
  if (!user) {
    throw new Error(`getOnboardingState: no user found for id "${userId}"`);
  }
  return {
    onboarded: user.profile.onboardedAt !== null,
    name: user.profile.name ?? user.name ?? null,
    email: user.profile.email ?? user.email ?? null,
  };
}

/** How often the passive progress-report email goes out. Mirrors
 * ReportPreference.cadence (a String column) plus an explicit "off". */
export type ReportCadenceChoice = "weekly" | "monthly" | "off";

/** Check-in email choice offered at onboarding: "off" disables it, "daily"/
 * "weekly" opt in at that cadence. Maps onto CheckinEmailPreference's
 * `enabled` + `cadence` pair. */
export type CheckinCadenceChoice = "off" | "daily" | "weekly";

export type CompleteOnboardingInput = {
  name: string;
  /** Progress-report cadence, or "off" to disable it. */
  reportCadence: ReportCadenceChoice;
  /** Check-in email cadence, or "off" to disable it. */
  checkinCadence: CheckinCadenceChoice;
};

/**
 * Persist the two-step onboarding for a profile: the confirmed name and the
 * two notification preferences, then stamp `onboardedAt` so the /you gate
 * stops redirecting here. All in one transaction so a half-saved onboarding
 * never leaves the user stuck re-answering. Report cadence "off" is stored as
 * the literal cadence value (the reports cron treats anything other than
 * weekly/monthly as "skip"). The check-in email choice splits into
 * CheckinEmailPreference's `enabled` (false for "off") and `cadence`
 * (defaults to "weekly" when off, since there's no prior cadence to keep).
 */
export async function completeOnboarding(
  userId: string,
  { name, reportCadence, checkinCadence }: CompleteOnboardingInput,
): Promise<void> {
  const profileId = await resolveProfileId(userId);
  const checkinEnabled = checkinCadence !== "off";
  const storedCadence = checkinCadence === "off" ? "weekly" : checkinCadence;
  await prisma.$transaction([
    prisma.profile.update({
      where: { id: profileId },
      data: { name, onboardedAt: new Date() },
    }),
    // Keep the acting user's own name in sync so the greeting (and any
    // auth-level display of `user.name`) matches what they entered here —
    // profile.name is canonical, this mirror just avoids a divergence for the
    // common single-user-per-profile case.
    prisma.user.update({
      where: { id: userId },
      data: { name },
    }),
    prisma.reportPreference.upsert({
      where: { profileId },
      create: { profileId, cadence: reportCadence },
      update: { cadence: reportCadence },
    }),
    prisma.checkinEmailPreference.upsert({
      where: { profileId },
      create: { profileId, enabled: checkinEnabled, cadence: storedCadence },
      update: { enabled: checkinEnabled, cadence: storedCadence },
    }),
  ]);
}

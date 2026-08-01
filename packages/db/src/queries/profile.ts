import { createHmac, timingSafeEqual } from "node:crypto";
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

/**
 * Re-point `userId` at `targetProfileId`, moving the user's login identity
 * (email/name) onto that profile and deleting the user's now-orphaned old
 * profile. No-op if the user is already on the target. Shared by the
 * anonymous→real conversion (`onLinkAccount`) and the MCP-first claim flow.
 *
 * DANGER: this deletes the user's *current* profile (cascading to any data on
 * it). Callers must only pass a `userId` whose current profile is safe to
 * discard — a freshly-minted, empty one. The claim path enforces that with
 * `isProfileEmpty` before calling; `onLinkAccount` passes the just-created
 * real user, whose profile is always fresh.
 */
export async function attachUserToProfile(
  userId: string,
  targetProfileId: string,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { profileId: true, email: true, name: true },
  });
  if (!user || user.profileId === targetProfileId) return;
  const orphanProfileId = user.profileId;
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { profileId: targetProfileId },
    }),
    prisma.profile.update({
      where: { id: targetProfileId },
      data: { email: user.email ?? null, name: user.name ?? null },
    }),
    prisma.profile.delete({ where: { id: orphanProfileId } }),
  ]);
}

/** True only when a profile has no *paid* billing history and no user-owned
 * data and hasn't been onboarded — i.e. a throwaway profile that's safe to
 * discard in a merge. Deliberately conservative: any signal of a real,
 * in-use account returns false so the claim flow never clobbers someone's
 * data.
 *
 * `subscription` alone no longer disqualifies a profile: every profile now
 * gets a free $0/mo `Subscription` auto-enrolled at creation (see
 * `enrollFreeTier` in `@repo/billing`), so a bare subscription is no longer a
 * signal of real use — only a subscription on a tier that was ever actually
 * paid for (`unitAmountCents > 0`) is. `billingAccount` is dropped from this
 * check entirely for the same reason: a `BillingAccount` is now created by
 * every free-tier enrollment too, so its mere presence carries no signal —
 * the paid-tier check on `subscription` is what actually matters. */
export async function isProfileEmpty(profileId: string): Promise<boolean> {
  const p = await prisma.profile.findUnique({
    where: { id: profileId },
    select: {
      onboardedAt: true,
      subscription: { select: { id: true, tier: { select: { unitAmountCents: true } } } },
      _count: {
        select: {
          chatThreads: true,
          conversationSummaries: true,
          moodCheckins: true,
          goals: true,
          insights: true,
          narrativeReports: true,
          techniqueUsages: true,
        },
      },
    },
  });
  if (!p) return false;
  if (p.onboardedAt) return false;
  if (p.subscription && p.subscription.tier.unitAmountCents > 0) return false;
  const c = p._count;
  return (
    c.chatThreads +
      c.conversationSummaries +
      c.moodCheckins +
      c.goals +
      c.insights +
      c.narrativeReports +
      c.techniqueUsages ===
    0
  );
}

// --- MCP-first "claim your guest account" flow --------------------------------
// A guest who connected via MCP (and may never have opened a browser) upgrades
// by getting a signed link that, once they authenticate in any browser, merges
// the new login onto their guest Profile. See docs/decisions/profile-vs-user.md.

const CLAIM_TTL_MS = 30 * 60_000;

function claimSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required to sign profile claim tokens");
  }
  return secret;
}

/** Sign a short-lived token binding a claim to a specific Profile. Stateless
 * (HMAC over `{profileId, expiry}`) — no DB row to store or clean up. */
export function createProfileClaimToken(profileId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ p: profileId, e: Date.now() + CLAIM_TTL_MS }),
  ).toString("base64url");
  const sig = createHmac("sha256", claimSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

/** Validate a claim token; returns the bound profileId or null (bad signature,
 * malformed, or expired). Constant-time signature comparison. */
export function verifyProfileClaimToken(token: string): { profileId: string } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", claimSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      p?: unknown;
      e?: unknown;
    };
    if (typeof parsed.p !== "string" || typeof parsed.e !== "number") return null;
    if (Date.now() > parsed.e) return null;
    return { profileId: parsed.p };
  } catch {
    return null;
  }
}

export type StartProfileUpgradeResult =
  | { status: "ok"; token: string }
  | { status: "already-registered" }
  | { status: "no-user" };

/** Begin an upgrade for the calling (guest) user: guard that they're actually
 * anonymous, then mint a claim token for their Profile. */
export async function startProfileUpgrade(userId: string): Promise<StartProfileUpgradeResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAnonymous: true, profileId: true },
  });
  if (!user) return { status: "no-user" };
  if (!user.isAnonymous) return { status: "already-registered" };
  return { status: "ok", token: createProfileClaimToken(user.profileId) };
}

export type ClaimProfileResult = "ok" | "invalid" | "existing-account";

/**
 * Finalize a claim: attach the just-authenticated `userId` to the Profile
 * named by `token`. Only proceeds when the acting user's *current* profile is
 * empty — if they signed in with an email that already has a real account,
 * returns "existing-account" and changes nothing (their data is never merged
 * or deleted). Idempotent when already on the target profile.
 */
export async function claimProfile(userId: string, token: string): Promise<ClaimProfileResult> {
  const parsed = verifyProfileClaimToken(token);
  if (!parsed) return "invalid";
  const targetProfileId = parsed.profileId;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { profileId: true },
  });
  if (!user) return "invalid";
  if (user.profileId === targetProfileId) return "ok"; // already merged

  const target = await prisma.profile.findUnique({
    where: { id: targetProfileId },
    select: { id: true },
  });
  if (!target) return "invalid";

  if (!(await isProfileEmpty(user.profileId))) return "existing-account";

  await attachUserToProfile(userId, targetProfileId);
  return "ok";
}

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

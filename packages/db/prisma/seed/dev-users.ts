import { prisma } from "../../src/index";
import { grantSeededAccess } from "./access";
import type { ActivityLevel } from "./activity";

// Kept as a literal (not imported from @repo/billing) — this seed script
// lives in @repo/db, which @repo/billing depends on, so importing back would
// be a cycle. Balances here are stored in millicredits (Phase 3,
// docs/plans/credit-metering-hardening.md), same as every other
// BillingAccount.creditMilliBalance write.
const CREDIT_SUBUNITS = 1_000;

interface DevUserDef {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  tierId?: string; // For paid tier users
  /** Drives how much history downstream seed modules generate for this
   * profile — see ./activity.ts. */
  activity: ActivityLevel;
  /** Skips both the invite and the billing enrollment, leaving a signed-up
   * account the access gate turns away — see `BASE_DEV_USERS`' last entry. */
  blocked?: true;
}

/** The profile info every other seed module needs: who to write history for,
 * and how much of it (see ./activity.ts). */
export interface SeededProfile {
  userId: string;
  profileId: string;
  role: "user" | "admin";
  activity: ActivityLevel;
}

// A spread of engagement levels so the admin dashboards and per-user pages
// show something other than one flat, identical dev user: a heavy daily
// user, a normal one, someone barely using it, and a brand-new signup with
// no history at all (useful for empty states).
const BASE_DEV_USERS: DevUserDef[] = [
  {
    id: "dev-seed-user",
    email: "dev-user@local.test",
    name: "Dev User",
    role: "user",
    activity: "moderate",
  },
  {
    id: "dev-seed-admin",
    email: "dev-admin@local.test",
    name: "Dev Admin",
    role: "admin",
    activity: "moderate",
  },
  {
    id: "dev-seed-poweruser",
    email: "dev-poweruser@local.test",
    name: "Dev Power User",
    role: "user",
    activity: "power",
  },
  {
    id: "dev-seed-quiet",
    email: "dev-quiet@local.test",
    name: "Dev Quiet User",
    role: "user",
    activity: "light",
  },
  {
    id: "dev-seed-new",
    email: "dev-new@local.test",
    name: "Dev New User",
    role: "user",
    activity: "new",
  },
  // The one dev account deliberately left *outside* the app: signed up, never
  // invited, so `hasAccess` turns it away and every protected page redirects
  // it to /waitlist. That's the state /waitlist's signed-in join button exists
  // for, and the switcher is the only practical way to get into it — every
  // other dev user is invited (./access.ts), and a real uninvited signup means
  // waiting on a magic link to an address nobody owns. Gets no
  // BillingAccount either: a real blocked profile is activated lazily once
  // access lands (checkAppAccess -> activateProfileAccess), so enrolling this
  // one would seed a state no real account passes through.
  {
    id: "dev-seed-blocked",
    email: "dev-blocked@local.test",
    name: "Dev Blocked User",
    role: "user",
    activity: "new",
    blocked: true,
  },
];

export type SeedTier = { id: string; name: string; credits: number };

/**
 * Give a seeded profile the billing state a real signup would have — the
 * seed's stand-in for `@repo/billing`'s `enrollFreeTier` +
 * `syncNewSubscriptionWithInitialGrant`, which it can't call directly
 * (`@repo/billing` depends on this package, so importing back would be a
 * cycle — same reason `CREDIT_SUBUNITS` is a literal above).
 *
 * **The `BillingAccount` is written unconditionally, before anything else.**
 * It used to be created only for users seeded onto a tier, which left every
 * base dev user with no row at all — and `BillingAccount` is the only place
 * credits live, so those users had `creditsBalance: 0`, `canUseLlm: false`,
 * and every AI feature blocked. It also had a sharper edge: a top-up
 * purchase resolves its profile from Stripe metadata and then writes to this
 * row, so a buyer without one had nowhere for paid-for credits to land (see
 * `topup.ts`'s `hasBillingAccount` and packages/billing/AGENTS.md). Real
 * signups get this row from `enrollFreeTier`; seeded users bypass Better
 * Auth's `user.create.before` hook entirely and so never did.
 *
 * `tier` may be null when the catalog has no active $0 `PriceTier` to enroll
 * into. That's the one case where the row is created without a subscription
 * or a grant: an account with no credits is a normal state the app handles,
 * an account that doesn't exist is not.
 *
 * Exported for reuse by `./eval-user.ts` — the eval harness's dedicated
 * test account needs exactly the same "give it a real BillingAccount and a
 * subscription, bypassing Better Auth's `user.create.before` hook" setup
 * this file already does for dev users, so it's shared rather than
 * duplicated.
 */
export async function enrollSeededProfile(
  userId: string,
  profileId: string,
  tier: SeedTier | null,
): Promise<void> {
  const account = await prisma.billingAccount.upsert({
    where: { profileId },
    create: { profileId, stripeCustomerId: `cus_dev_${userId}` },
    update: {},
  });

  if (!tier) return;

  const now = new Date();
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  await prisma.subscription.upsert({
    where: { profileId },
    create: {
      id: `sub_dev_${userId}`,
      profileId,
      tierId: tier.id,
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: false,
    },
    update: {
      tierId: tier.id,
      status: "active",
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: false,
    },
  });

  // Whole credits -> millicredits at the write boundary, same as
  // @repo/billing's sync.ts applyGrantForState. Subscription-sourced, so
  // subscriptionMilliBalance (not topupMilliBalance) — see BillingAccount's
  // schema doc comment for the split.
  const creditGrantMilli = tier.credits * CREDIT_SUBUNITS;
  // Balance already at this tier's allotment — a reseed, not a new grant.
  // The balance write itself is a SET and so is safely repeatable, but the
  // ledger row is an insert: without this, every reseed stacked another
  // "grant" row per user and the billing page's credit chart and transaction
  // history drifted further from reality each run.
  if (account.subscriptionMilliBalance === creditGrantMilli) return;

  await prisma.billingAccount.update({
    where: { profileId },
    data: { subscriptionMilliBalance: creditGrantMilli },
  });

  await prisma.creditTransaction.create({
    data: {
      profileId,
      type: "grant",
      milliAmount: creditGrantMilli,
      milliBalanceAfter: creditGrantMilli,
      note: `Initial grant for tier: ${tier.name}`,
    },
  });
}

export async function seedDevUsers(): Promise<SeededProfile[]> {
  const devUsers: DevUserDef[] = [...BASE_DEV_USERS];

  const tiers = await prisma.priceTier.findMany({
    where: { active: true },
    orderBy: { unitAmountCents: "asc" },
  });
  const tierById = new Map(tiers.map((tier) => [tier.id, tier]));

  // What every base dev user is enrolled in, mirroring `enrollFreeTier`: the
  // active $0 tier, whichever one that is. Null when the catalog hasn't been
  // bootstrapped yet — see `enrollSeededProfile` for what that costs.
  const freeTier = tiers.find((tier) => tier.unitAmountCents === 0) ?? null;
  if (!freeTier) {
    console.warn(
      "[seed] no active $0 PriceTier — base dev users get a BillingAccount but no subscription or credits. " +
        "Has the free-tier Price been created and catalog-synced yet?",
    );
  }

  // One extra user per *paid* tier, so every tier has a dev account sitting
  // on it. The $0 tier is skipped because the base users above already cover
  // it.
  //
  // Keyed on the tier's price, not its name: every tier in the Stripe account
  // is literally called "Usage credits", so a name-derived id collapsed all
  // of them onto a single `dev-seed-usage-credits` user that each iteration
  // upserted over the last — leaving exactly one tiered dev user, holding
  // whichever tier happened to sort last, and no account at all on the
  // others.
  for (const tier of tiers) {
    if (tier.unitAmountCents === 0) continue;
    const slug = `tier-${tier.unitAmountCents}`;
    devUsers.push({
      id: `dev-seed-${slug}`,
      email: `dev-${slug}@local.test`,
      name: `Dev ${tier.name} ($${(tier.unitAmountCents / 100).toFixed(2)})`,
      role: "user",
      tierId: tier.id,
      activity: "moderate",
    });
  }

  const seededProfiles: SeededProfile[] = [];

  for (const user of devUsers) {
    const profileFields = {
      email: user.email,
      name: user.name,
      onboardedAt: new Date(),
    };

    // Don't pass tierId/activity/blocked to user.upsert — none is a User field
    const { tierId, activity, blocked, ...userFields } = user;

    const createdUser = await prisma.user.upsert({
      where: { id: user.id },
      create: {
        ...userFields,
        emailVerified: true,
        profile: { create: profileFields },
      },
      update: {
        ...userFields,
        emailVerified: true,
        profile: { update: profileFields },
      },
    });

    // Left out of the returned list as well as the enrollment below: the
    // downstream modules generate sessions, goals, and check-ins from it, and
    // an account that can't reach the app can't have accumulated any.
    if (blocked) continue;

    seededProfiles.push({
      userId: createdUser.id,
      profileId: createdUser.profileId,
      role: user.role,
      activity,
    });

    // Every dev user, not just the tiered ones — see `enrollSeededProfile`.
    await enrollSeededProfile(
      createdUser.id,
      createdUser.profileId,
      (tierId ? tierById.get(tierId) : freeTier) ?? null,
    );

    // Billing alone isn't enough to get in: access is derived from
    // `InviteCode`, and a seeded user has no consumed invite unless we write
    // one — see ./access.ts. Without this every dev user, credits and history
    // and all, bounced straight to /waitlist.
    await grantSeededAccess(createdUser.id, user.email);
  }

  console.log(
    `Seeded ${devUsers.length} dev users (${seededProfiles.length} with access, ` +
      `${devUsers.length - seededProfiles.length} blocked).`,
  );
  return seededProfiles;
}

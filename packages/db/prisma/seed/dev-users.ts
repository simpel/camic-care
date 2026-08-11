import { prisma } from "../../src/index";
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
];

export async function seedDevUsers(): Promise<SeededProfile[]> {
  const devUsers: DevUserDef[] = [...BASE_DEV_USERS];

  // Fetch all active price tiers to create users for each one
  const tiers = await prisma.priceTier.findMany({
    where: { active: true },
    orderBy: { unitAmountCents: "asc" },
  });

  // Add a user for each tier (skip the free tier, as we already have the base user)
  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i];
    const tierName = tier.name.toLowerCase().replace(/\s+/g, "-");
    devUsers.push({
      id: `dev-seed-${tierName}`,
      email: `dev-${tierName}@local.test`,
      name: `Dev ${tier.name}`,
      role: "user",
      tierId: tier.id,
      activity: "moderate",
    });
  }

  const seededProfiles: SeededProfile[] = [];

  // Upsert all users with their profiles
  for (const user of devUsers) {
    const profileFields = {
      email: user.email,
      name: user.name,
      onboardedAt: new Date(),
    };

    // Don't pass tierId/activity to user.upsert - neither is a User field
    const { tierId, activity, ...userFields } = user;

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

    seededProfiles.push({
      userId: createdUser.id,
      profileId: createdUser.profileId,
      role: user.role,
      activity,
    });

    // If this user should have a paid subscription, create/sync it
    if (user.tierId) {
      const profile = await prisma.profile.findUnique({
        where: { id: createdUser.profileId },
      });
      if (!profile) continue;

      // Ensure billing account exists
      const billingAccount = await prisma.billingAccount.upsert({
        where: { profileId: profile.id },
        create: {
          profileId: profile.id,
          stripeCustomerId: `cus_dev_${user.id}`,
          subscriptionMilliBalance: 0,
          topupMilliBalance: 0,
        },
        update: {},
      });

      // Create subscription for this tier
      const tier = await prisma.priceTier.findUnique({
        where: { id: user.tierId },
      });
      if (!tier) continue;

      const now = new Date();
      const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

      await prisma.subscription.upsert({
        where: { profileId: profile.id },
        create: {
          id: `sub_dev_${user.id}`,
          profileId: profile.id,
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

      // Grant initial credits — tier.credits is whole credits, converted to
      // millicredits at the write boundary, same as @repo/billing's
      // sync.ts applyGrantForState. Subscription-sourced, so
      // subscriptionMilliBalance (not topupMilliBalance) — see
      // BillingAccount's schema doc comment for the split.
      const creditGrantMilli = tier.credits * CREDIT_SUBUNITS;
      await prisma.billingAccount.update({
        where: { id: billingAccount.id },
        data: { subscriptionMilliBalance: creditGrantMilli },
      });

      await prisma.creditTransaction.create({
        data: {
          profileId: profile.id,
          type: "grant",
          milliAmount: creditGrantMilli,
          milliBalanceAfter: creditGrantMilli,
          note: `Initial grant for tier: ${tier.name}`,
        },
      });
    }
  }

  console.log(`Seeded ${devUsers.length} dev users.`);
  return seededProfiles;
}

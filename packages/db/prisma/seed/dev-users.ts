import { prisma } from "../../src/index";

interface DevUserDef {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  tierId?: string; // For paid tier users
}

const BASE_DEV_USERS: DevUserDef[] = [
  {
    id: "dev-seed-user",
    email: "dev-user@local.test",
    name: "Dev User",
    role: "user",
  },
  {
    id: "dev-seed-admin",
    email: "dev-admin@local.test",
    name: "Dev Admin",
    role: "admin",
  },
];

export async function seedDevUsers() {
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
    });
  }

  // Upsert all users with their profiles
  for (const user of devUsers) {
    const profileFields = {
      email: user.email,
      name: user.name,
      onboardedAt: new Date(),
    };

    // Don't pass tierId to user.upsert - it's not a User field
    const { tierId, ...userFields } = user;

    const createdUser = await prisma.user.upsert({
      where: { id: user.id },
      create: { ...userFields, emailVerified: true, profile: { create: profileFields } },
      update: { ...userFields, emailVerified: true, profile: { update: profileFields } },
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
          creditsBalance: 0,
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

      // Grant initial credits
      const creditGrant = tier.credits;
      await prisma.billingAccount.update({
        where: { id: billingAccount.id },
        data: { creditsBalance: creditGrant },
      });

      await prisma.creditTransaction.create({
        data: {
          profileId: profile.id,
          type: "grant",
          amount: creditGrant,
          balanceAfter: creditGrant,
          note: `Initial grant for tier: ${tier.name}`,
        },
      });
    }
  }

  console.log(`Seeded ${devUsers.length} dev users.`);
}

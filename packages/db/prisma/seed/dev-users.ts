import { prisma } from "../../src/index";

const DEV_USERS = [
  {
    id: "dev-seed-user",
    email: "dev-user@local.test",
    name: "Dev User",
    role: "user",
    isAnonymous: false,
  },
  {
    id: "dev-seed-admin",
    email: "dev-admin@local.test",
    name: "Dev Admin",
    role: "admin",
    isAnonymous: false,
  },
  {
    id: "dev-seed-anon",
    email: "dev-anon@local.test",
    name: "Dev Anonymous",
    role: "user",
    isAnonymous: true,
  },
] as const;

export async function seedDevUsers() {
  for (const user of DEV_USERS) {
    // Seed the profile's in-app identity from the dev user, and mark
    // non-anonymous dev users as already onboarded so logging in as them
    // (via the dev switcher) lands in the app rather than the /onboarding
    // gate. The anon dev user stays un-onboarded, matching real guests.
    const profileFields = {
      email: user.email,
      name: user.name,
      onboardedAt: user.isAnonymous ? null : new Date(),
    };
    await prisma.user.upsert({
      where: { id: user.id },
      create: { ...user, emailVerified: true, profile: { create: profileFields } },
      update: { ...user, emailVerified: true, profile: { update: profileFields } },
    });
  }
  console.log(`Seeded ${DEV_USERS.length} dev users.`);
}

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
    await prisma.user.upsert({
      where: { id: user.id },
      create: { ...user, emailVerified: true, profile: { create: {} } },
      update: { ...user, emailVerified: true },
    });
  }
  console.log(`Seeded ${DEV_USERS.length} dev users.`);
}

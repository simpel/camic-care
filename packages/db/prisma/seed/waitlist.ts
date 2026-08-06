import { prisma } from "../../src/index";

// Self-serve /waitlist joins an admin hasn't acted on yet — exercises the
// "Not invited" state on /admin/waitinglist without needing to click through
// the join form manually in every fresh dev environment.
const WAITLIST_SEED_EMAILS = [
  "amara.chen@example.com",
  "liam.oconnor@example.com",
  "priya.natarajan@example.com",
  "sofia.moretti@example.com",
  "kwame.mensah@example.com",
  "elena.petrova@example.com",
  "noah.fischer@example.com",
  "yuki.tanaka@example.com",
];

export async function seedWaitlist(): Promise<void> {
  const now = Date.now();
  await Promise.all(
    WAITLIST_SEED_EMAILS.map((email, i) =>
      prisma.waitlistEntry.upsert({
        where: { email },
        create: {
          email,
          // Staggered joins over the past several days, first entry most recent.
          createdAt: new Date(now - (i + 1) * 36 * 60 * 60 * 1000),
        },
        update: {},
      }),
    ),
  );
  console.log(`Seeded ${WAITLIST_SEED_EMAILS.length} waitlist entries.`);
}

import { prisma } from "../../src/index";
import { seedPendingInvite } from "./access";

// Self-serve /waitlist joins an admin hasn't acted on yet — exercises the
// "Not invited" state on /admin/waitinglist without needing to click through
// the join form manually in every fresh dev environment.
const WAITLIST_SEED_EMAILS = [
  "amara.chen@example.com",
  "liam.oconnor@example.com",
  "priya.natarajan@example.com",
  "sofia.moretti@example.com",
  "kwame.mensah@example.com",
];

// The other side of that table: invited, code minted and (as far as the app
// knows) emailed, still unconsumed because nobody has signed up with it. The
// seed used to have no example of this at all, so "Invited" and the invite
// codes table were both empty in every fresh environment. The dev users
// themselves cover the third state — invited *and* consumed (./access.ts).
const INVITED_SEED_EMAILS = [
  "elena.petrova@example.com",
  "noah.fischer@example.com",
  "yuki.tanaka@example.com",
];

/** Staggered joins over the past several days, first entry most recent. */
function joinedAt(now: number, index: number): Date {
  return new Date(now - (index + 1) * 36 * 60 * 60 * 1000);
}

export async function seedWaitlist(): Promise<void> {
  const now = Date.now();

  await Promise.all(
    WAITLIST_SEED_EMAILS.map((email, i) =>
      prisma.waitlistEntry.upsert({
        where: { email },
        create: { email, createdAt: joinedAt(now, i) },
        update: {},
      }),
    ),
  );

  // Sequential: each of these writes an InviteCode and then links the entry
  // to it, and Promise.all-ing unrelated upserts here buys nothing on a seed.
  for (const [i, email] of INVITED_SEED_EMAILS.entries()) {
    await seedPendingInvite(email, joinedAt(now, WAITLIST_SEED_EMAILS.length + i));
  }

  console.log(
    `Seeded ${WAITLIST_SEED_EMAILS.length} waitlist entries and ${INVITED_SEED_EMAILS.length} pending invites.`,
  );
}

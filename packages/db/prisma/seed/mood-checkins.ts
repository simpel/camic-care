import { prisma } from "../../src/index";
import { resolveProfileId } from "../../src/queries/profile";

const ADMIN_USER_ID = "dev-seed-admin";

// Ratings drift gently upward over the month so the dashboard trend and
// sessions_analyze's mood delta are visibly non-trivial locally.
const SAMPLE = [
  { daysAgo: 28, rating: 2, note: "Rough week, low energy." },
  { daysAgo: 25, rating: 2, note: null },
  { daysAgo: 22, rating: 3, note: "A bit steadier today." },
  { daysAgo: 19, rating: 3, note: null },
  { daysAgo: 16, rating: 3, note: "Sleep has been better." },
  { daysAgo: 13, rating: 4, note: null },
  { daysAgo: 10, rating: 4, note: "Handled the meeting without spiraling." },
  { daysAgo: 7, rating: 4, note: null },
  { daysAgo: 4, rating: 4, note: "Good stretch lately." },
  { daysAgo: 2, rating: 5, note: "Genuinely good day." },
  { daysAgo: 0, rating: 4, note: null },
];

export async function seedMoodCheckins() {
  const profileId = await resolveProfileId(ADMIN_USER_ID);
  await prisma.moodCheckin.deleteMany({ where: { profileId } });

  const now = Date.now();
  const data = SAMPLE.map((s) => ({
    profileId,
    rating: s.rating,
    note: s.note,
    createdAt: new Date(now - s.daysAgo * 24 * 60 * 60 * 1000),
  }));

  await prisma.moodCheckin.createMany({ data });
  console.log(`Seeded ${data.length} mood check-ins for admin user.`);
}

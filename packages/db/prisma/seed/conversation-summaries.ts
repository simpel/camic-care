import { prisma } from "../../src/index";
import { resolveProfileId } from "../../src/queries/profile";

const ADMIN_USER_ID = "dev-seed-admin";
const SPAN_DAYS = 30;

const SAMPLE_SUMMARIES = [
  {
    title: "Working through pre-interview anxiety",
    summary:
      "We talked through racing thoughts before an upcoming job interview. Practiced box breathing and reframed a few catastrophic predictions into more balanced ones.",
  },
  {
    title: "Unpacking a conflict with a sibling",
    summary:
      "Explored a recurring argument pattern with a sibling, identified the underlying need to feel heard, and drafted a calmer way to open the next conversation.",
  },
  {
    title: "Building a wind-down routine",
    summary:
      "Discussed trouble falling asleep after late-night screen time. Landed on a short wind-down routine and a consistent bedtime to try this week.",
  },
  {
    title: "Reframing a setback at work",
    summary:
      "Processed frustration after a project was deprioritized. Used cognitive reframing to separate the outcome from personal worth, and set one small next step.",
  },
  {
    title: "Check-in on mood and energy",
    summary:
      "A general check-in on mood over the past week. Energy has been low in the mornings; agreed to track it alongside sleep for a few days.",
  },
];

export async function seedConversationSummaries() {
  const profileId = await resolveProfileId(ADMIN_USER_ID);
  await prisma.conversationSummary.deleteMany({ where: { profileId } });

  const now = Date.now();
  const data = SAMPLE_SUMMARIES.map((sample, i) => ({
    profileId,
    title: sample.title,
    summary: sample.summary,
    createdAt: new Date(now - Math.floor((i / SAMPLE_SUMMARIES.length) * SPAN_DAYS * 24 * 60 * 60 * 1000)),
  }));

  await prisma.conversationSummary.createMany({ data });
  console.log(`Seeded ${data.length} conversation summaries for admin user.`);
}

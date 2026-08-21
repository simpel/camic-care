import "dotenv/config";
import { seedDevUsers } from "./dev-users";
import { seedSchoolsAndAreas } from "./schools-and-areas";
import { seedTechniques } from "./techniques";
import { seedArticles } from "./articles";
import { seedTechniqueUsage } from "./technique-usage";
import { seedSessions } from "./sessions";
import { seedConversationSummaries } from "./conversation-summaries";
import { seedMoodCheckins } from "./mood-checkins";
import { seedGoals } from "./goals";
import { seedLlmUsage } from "./llm-usage";
import { seedMcpToolEvents } from "./mcp-tool-events";
import { seedWaitlist } from "./waitlist";
import { seedModelPresets } from "./model-presets";
import { seedEvalUser } from "./eval-user";
import { seedSuggestionPolicy } from "./suggestion-policy";

async function main() {
  // On Vercel, NODE_ENV is "production" for both preview and production
  // builds — VERCEL_ENV is what actually distinguishes them. Block real
  // production outright; otherwise fall back to NODE_ENV for local runs
  // (VERCEL_ENV is unset there).
  const isVercelProduction = process.env.VERCEL_ENV === "production";
  const isLocalProduction =
    !process.env.VERCEL_ENV && process.env.NODE_ENV === "production";
  if (isVercelProduction || isLocalProduction) {
    throw new Error("Seeding is not allowed in production");
  }

  const profiles = await seedDevUsers();
  await seedSchoolsAndAreas();
  await seedTechniques();
  await seedArticles();
  await seedWaitlist();
  await seedModelPresets();
  await seedSuggestionPolicy();
  await seedEvalUser();

  // seedSessions needs techniques (just seeded) and profiles (just seeded);
  // conversation-summaries and llm-usage need the threads/messages it
  // creates, so it runs before them.
  const sessions = await seedSessions(profiles);

  await seedTechniqueUsage(profiles);
  await seedConversationSummaries(profiles, sessions);
  await seedMoodCheckins(profiles);
  await seedGoals(profiles);
  await seedLlmUsage(profiles, sessions);
  await seedMcpToolEvents(profiles);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../../src/index");
    await prisma.$disconnect();
  });

import { prisma } from "../../src/index";
import { ACTIVITY_PROFILES, daysAgoAt, pick, randomInt } from "./activity";
import type { SeededProfile } from "./dev-users";

// Every tool @repo/mcp registers (packages/mcp/src/server.ts) — kept as a
// literal list rather than imported, since the server module isn't meant to
// be pulled into a seed script.
const TOOL_NAMES = [
  "techniques_search",
  "techniques_get",
  "recall_conversation_summaries",
  "save_conversation_summary",
  "checkins_save",
  "goals_save",
  "goals_list",
  "sessions_list",
  "sessions_get",
  "sessions_analyze",
  "insights_deep",
];

const TECHNIQUE_SCOPED_TOOLS = new Set(["techniques_search", "techniques_get"]);

/** Seeds `McpToolEvent` rows in small bursts (a few calls a few seconds to
 * minutes apart) spread across each profile's activity span, rather than one
 * call per row scattered independently — the admin usage page derives
 * "sessions" from gaps between calls (see apps/web/lib/mcp-analytics.ts), so
 * unclustered timestamps would make every call its own session. */
export async function seedMcpToolEvents(
  profiles: SeededProfile[],
): Promise<void> {
  const techniques = await prisma.technique.findMany({
    select: { slug: true },
  });

  const profileIds = profiles.map((p) => p.profileId);
  await prisma.mcpToolEvent.deleteMany({
    where: { profileId: { in: profileIds } },
  });

  const data: {
    profileId: string;
    toolName: string;
    techniqueSlug: string | null;
    success: boolean;
    durationMs: number;
    createdAt: Date;
  }[] = [];

  for (const profile of profiles) {
    const volume = ACTIVITY_PROFILES[profile.activity];
    let remaining = volume.mcpToolEvents;

    while (remaining > 0) {
      const burstSize = Math.min(remaining, randomInt(1, 5));
      let t = daysAgoAt(randomInt(0, volume.spanDays)).getTime();

      for (let i = 0; i < burstSize; i++) {
        if (i > 0) t += randomInt(15, 240) * 1000;
        const toolName = pick(TOOL_NAMES);

        data.push({
          profileId: profile.profileId,
          toolName,
          techniqueSlug:
            TECHNIQUE_SCOPED_TOOLS.has(toolName) && techniques.length > 0
              ? pick(techniques).slug
              : null,
          success: Math.random() < 0.93,
          durationMs: randomInt(80, 2500),
          createdAt: new Date(t),
        });
      }

      remaining -= burstSize;
    }
  }

  if (data.length > 0) {
    await prisma.mcpToolEvent.createMany({ data });
  }
  console.log(
    `Seeded ${data.length} MCP tool events across ${profiles.length} profiles.`,
  );
}

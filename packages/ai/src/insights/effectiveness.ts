import "server-only";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { z } from "zod";
import { runGenerateObject, type Defer } from "../run-llm";
import { DAY_MS, average, round1 } from "./stats";
import { type EffectivenessInsight, type TechniqueEffectiveness } from "./types";

/** A technique needs at least this many usages in the window before its
 * effectiveness is reported at all — below that there's nothing to average. */
const MIN_USAGES_FOR_TECHNIQUE = 3;
/** Below this many post-usage mood samples, the average is flagged
 * low-confidence rather than hidden — still shown, just caveated. */
const LOW_CONFIDENCE_SAMPLE_SIZE = 5;
const POST_USAGE_WINDOW_MS = 48 * 60 * 60 * 1000;
/** Default number of techniques `topRecommendedTechniques` surfaces. */
const DEFAULT_RECOMMENDATION_LIMIT = 2;

const LlmRecommendationsSchema = z.object({
  recommendations: z.array(z.string().min(1)).default([]),
});

function buildPrompt(stats: TechniqueEffectiveness[]): string {
  const lines = stats.map((t) => {
    const parts = [
      `${t.name} (${t.school}): used ${t.usageCount}x`,
      `avg mood in the 48h after use: ${t.avgMoodAfter48h ?? "n/a"}`,
      `baseline mood over the window: ${t.baselineMood ?? "n/a"}`,
      `delta: ${t.delta ?? "n/a"}`,
      `sample size: ${t.sampleSize}${t.lowConfidence ? " (low confidence — small sample)" : ""}`,
    ];
    return `- ${parts.join(", ")}`;
  });

  return [
    "Here are computed statistics — not raw session text — on how this user's mood in " +
      "the 48 hours after using each therapy technique compares to their baseline mood " +
      "over the same window (1-10 scale, so delta is in mood-rating points):",
    "",
    ...lines,
    "",
    "Write 2-3 short, grounded recommendation sentences based only on these numbers. " +
      "Be honest about small sample sizes and low-confidence results — do not overstate " +
      "certainty. Do not recommend a technique whose delta is null or negative as if it " +
      "were effective. Address the person as \"you\", speaking directly to them, warm but " +
      "not clinical. Do not invent techniques or numbers not listed above.",
  ].join("\n");
}

export async function computeEffectiveness(
  userId: string,
  windowDays: number,
  opts?: { defer?: Defer },
): Promise<EffectivenessInsight> {
  const since = new Date(Date.now() - windowDays * DAY_MS);
  const profileId = await resolveProfileId(userId);

  const [usages, checkins] = await Promise.all([
    prisma.techniqueUsage.findMany({
      where: { profileId, createdAt: { gte: since } },
      include: { technique: { include: { school: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.moodCheckin.findMany({
      where: { profileId, createdAt: { gte: since } },
      select: { rating: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const baselineMood = average(checkins.map((c) => c.rating));

  const byTechnique = new Map<
    string,
    { slug: string; name: string; school: string; usedAt: Date[] }
  >();
  for (const usage of usages) {
    const key = usage.technique.slug;
    const entry = byTechnique.get(key) ?? {
      slug: key,
      name: usage.technique.name,
      school: usage.technique.school.name,
      usedAt: [],
    };
    entry.usedAt.push(usage.createdAt);
    byTechnique.set(key, entry);
  }

  const techniques: TechniqueEffectiveness[] = [];
  for (const entry of byTechnique.values()) {
    if (entry.usedAt.length < MIN_USAGES_FOR_TECHNIQUE) continue;

    const postRatings: number[] = [];
    for (const usedAt of entry.usedAt) {
      const windowEnd = usedAt.getTime() + POST_USAGE_WINDOW_MS;
      for (const checkin of checkins) {
        const t = checkin.createdAt.getTime();
        if (t > usedAt.getTime() && t <= windowEnd) postRatings.push(checkin.rating);
      }
    }

    const avgMoodAfter48h = average(postRatings);
    const delta =
      avgMoodAfter48h !== null && baselineMood !== null
        ? round1(avgMoodAfter48h - baselineMood)
        : null;
    const sampleSize = postRatings.length;

    techniques.push({
      slug: entry.slug,
      name: entry.name,
      school: entry.school,
      usageCount: entry.usedAt.length,
      avgMoodAfter48h,
      baselineMood,
      delta,
      sampleSize,
      lowConfidence: sampleSize < LOW_CONFIDENCE_SAMPLE_SIZE,
    });
  }

  if (techniques.length === 0) {
    return { techniques: [], recommendations: [] };
  }

  techniques.sort((a, b) => (b.delta ?? -Infinity) - (a.delta ?? -Infinity));

  const { recommendations } = await runGenerateObject({
    userId,
    feature: "insight_effectiveness",
    schema: LlmRecommendationsSchema,
    prompt: buildPrompt(techniques),
    defer: opts?.defer,
  });

  return { techniques, recommendations };
}

/**
 * The techniques worth actively suggesting again: excludes anything flagged
 * `lowConfidence` (small sample, not a solid enough basis to push) and
 * anything that didn't actually help (`delta` null or <= 0), then returns
 * the top `limit` by `delta` descending. `techniques` on the insight is
 * already sorted this way, but filters first rather than just slicing so a
 * low-confidence or non-positive entry ahead of a later qualifying one can't
 * shadow it. Pure and synchronous — reads only the already-computed
 * `EffectivenessInsight`, no new stats and no LLM call, so it's cheap enough
 * to call from a read-only path like the chat opening line.
 */
export function topRecommendedTechniques(
  effectiveness: EffectivenessInsight,
  limit = DEFAULT_RECOMMENDATION_LIMIT,
): TechniqueEffectiveness[] {
  return effectiveness.techniques
    .filter((t) => !t.lowConfidence && t.delta !== null && t.delta > 0)
    .sort((a, b) => (b.delta as number) - (a.delta as number))
    .slice(0, limit);
}

import { prisma } from "../../src/index";
import {
  ACTIVITY_PROFILES,
  type ActivityLevel,
  daysAgoAt,
  pick,
  randomInt,
} from "./activity";
import type { SeededProfile } from "./dev-users";
import type { SeededSessionsResult } from "./sessions";

// A small, hand-entered subset of @repo/ai's MODEL_PRICES (list price in USD
// per 1M tokens), duplicated here rather than imported — this seed script
// lives in @repo/db, which @repo/ai depends on, so importing back would be a
// cycle (same reasoning as dev-users.ts's CREDIT_SUBUNITS literal). Only the
// models this seed actually uses are listed; keep in sync loosely, exact
// pricing doesn't matter for dev data.
const SEED_MODEL_PRICES: Record<
  string,
  { input: number; cachedInput?: number; output: number }
> = {
  "gpt-6-luna": { input: 0.1, cachedInput: 0.01, output: 0.5 },
};

function computeCostMicroUsd(
  model: string,
  inputTokens: number,
  cachedInputTokens: number,
  outputTokens: number,
): number {
  const price = SEED_MODEL_PRICES[model]!;
  const uncachedInput = inputTokens - cachedInputTokens;
  const costUsd =
    (uncachedInput * price.input) / 1_000_000 +
    (cachedInputTokens * (price.cachedInput ?? price.input)) / 1_000_000 +
    (outputTokens * price.output) / 1_000_000;
  return Math.round(costUsd * 1_000_000);
}

// Conversation-tier models a chat reply's LlmUsage row picks from — one
// deployment on Azure today (packages/ai/src/azure-models.ts).
const CHAT_MODELS: { model: string; weight: number }[] = [{ model: "gpt-6-luna", weight: 1 }];

function weightedModel(options: { model: string; weight: number }[]): string {
  const total = options.reduce((sum, o) => sum + o.weight, 0);
  let roll = Math.random() * total;
  for (const option of options) {
    roll -= option.weight;
    if (roll <= 0) return option.model;
  }
  return options[options.length - 1]!.model;
}

// Extraction-tier background features — small token counts.
const BACKGROUND_FEATURES: {
  feature: string;
  model: string;
  inputRange: [number, number];
  outputRange: [number, number];
}[] = [
  {
    feature: "insight_patterns",
    model: "gpt-6-luna",
    inputRange: [400, 1200],
    outputRange: [80, 250],
  },
  {
    feature: "insight_effectiveness",
    model: "gpt-6-luna",
    inputRange: [400, 1200],
    outputRange: [80, 250],
  },
  {
    feature: "insight_themes",
    model: "gpt-6-luna",
    inputRange: [400, 1200],
    outputRange: [80, 250],
  },
  {
    feature: "checkin_tags",
    model: "gpt-6-luna",
    inputRange: [200, 600],
    outputRange: [20, 80],
  },
  {
    feature: "opening_greeting",
    model: "gpt-6-luna",
    inputRange: [150, 400],
    outputRange: [20, 60],
  },
  {
    feature: "formulation",
    model: "gpt-6-luna",
    inputRange: [600, 1800],
    outputRange: [150, 400],
  },
  {
    feature: "report",
    model: "gpt-6-luna",
    inputRange: [800, 2200],
    outputRange: [300, 700],
  },
  {
    feature: "summary",
    model: "gpt-6-luna",
    inputRange: [500, 1500],
    outputRange: [100, 300],
  },
  {
    feature: "session_invite",
    model: "gpt-6-luna",
    inputRange: [200, 500],
    outputRange: [30, 90],
  },
  {
    feature: "session_title",
    model: "gpt-6-luna",
    inputRange: [150, 500],
    outputRange: [5, 20],
  },
];

const BACKGROUND_ROW_COUNT: Record<ActivityLevel, number> = {
  power: 14,
  moderate: 7,
  light: 2,
  new: 0,
};

/** Resolves each `Feature`'s seeded `ModelPreset`/margin, the same way
 * `feature-preset-cache.ts` does at runtime — so locally-seeded `LlmUsage`
 * rows carry a real `modelPresetId`/`marginPercentAtCall` snapshot and
 * `/admin/billing`'s realized-margin panel has non-empty data to show,
 * instead of every row landing in the "No preset recorded" bucket. Reads
 * `FeatureModelAssignment`/`ModelPreset` rather than importing @repo/ai's
 * cache module directly (same reasoning as `SEED_MODEL_PRICES` above — this
 * package can't depend on @repo/ai). Assumes migrations have already run
 * (the `20260811140000_model_presets` migration seeds these tables), which
 * is always true by the time `pnpm db:seed` runs.
 */
async function resolveFeaturePresets(): Promise<{
  byFeature: Map<string, { presetId: string; marginPercent: number }>;
  defaultPreset: { presetId: string; marginPercent: number } | null;
}> {
  const [assignments, defaultRow] = await Promise.all([
    prisma.featureModelAssignment.findMany({
      select: { feature: true, presetId: true, preset: { select: { marginPercent: true } } },
    }),
    prisma.modelPreset.findFirst({
      where: { isDefault: true },
      select: { id: true, marginPercent: true },
    }),
  ]);

  return {
    byFeature: new Map(
      assignments.map((row) => [row.feature, { presetId: row.presetId, marginPercent: row.preset.marginPercent }]),
    ),
    defaultPreset: defaultRow ? { presetId: defaultRow.id, marginPercent: defaultRow.marginPercent } : null,
  };
}

/** Seeds an `LlmUsage` row for every seeded assistant chat message, plus a
 * spread of background-feature rows (insights, reports, check-in tags,
 * etc) per profile — so the admin cost panel and per-model/per-profile
 * breakdowns have real data locally instead of an empty table. */
export async function seedLlmUsage(
  profiles: SeededProfile[],
  sessions: SeededSessionsResult,
): Promise<void> {
  const profileIds = profiles.map((p) => p.profileId);
  await prisma.llmUsage.deleteMany({
    where: { profileId: { in: profileIds } },
  });

  const { byFeature, defaultPreset } = await resolveFeaturePresets();
  function presetSnapshotFor(feature: string): { modelPresetId: string | null; marginPercentAtCall: number | null } {
    const resolved = byFeature.get(feature) ?? defaultPreset;
    return resolved
      ? { modelPresetId: resolved.presetId, marginPercentAtCall: resolved.marginPercent }
      : { modelPresetId: null, marginPercentAtCall: null };
  }

  const data: {
    profileId: string;
    feature: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    cachedInputTokens: number;
    costMicroUsd: number;
    modelPresetId: string | null;
    marginPercentAtCall: number | null;
    createdAt: Date;
  }[] = [];

  for (const message of sessions.assistantMessages) {
    const model = weightedModel(CHAT_MODELS);
    const price = SEED_MODEL_PRICES[model]!;
    const inputTokens = randomInt(150, 1200);
    const outputTokens = randomInt(60, 350);
    const cachedInputTokens =
      price.cachedInput && Math.random() < 0.5
        ? Math.round(inputTokens * 0.2)
        : 0;

    data.push({
      profileId: message.profileId,
      feature: "chat",
      model,
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      cachedInputTokens,
      costMicroUsd: computeCostMicroUsd(
        model,
        inputTokens,
        cachedInputTokens,
        outputTokens,
      ),
      ...presetSnapshotFor("chat"),
      createdAt: message.createdAt,
    });
  }

  for (const profile of profiles) {
    const volume = ACTIVITY_PROFILES[profile.activity];
    const rowCount = BACKGROUND_ROW_COUNT[profile.activity];

    for (let i = 0; i < rowCount; i++) {
      const config = pick(BACKGROUND_FEATURES);
      const inputTokens = randomInt(...config.inputRange);
      const outputTokens = randomInt(...config.outputRange);

      data.push({
        profileId: profile.profileId,
        feature: config.feature,
        model: config.model,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        cachedInputTokens: 0,
        costMicroUsd: computeCostMicroUsd(
          config.model,
          inputTokens,
          0,
          outputTokens,
        ),
        ...presetSnapshotFor(config.feature),
        createdAt: daysAgoAt(randomInt(0, volume.spanDays)),
      });
    }
  }

  if (data.length > 0) {
    await prisma.llmUsage.createMany({ data });
  }
  console.log(
    `Seeded ${data.length} LLM usage rows across ${profiles.length} profiles.`,
  );
}

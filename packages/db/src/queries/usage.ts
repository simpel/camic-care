import { prisma } from "../index";

/**
 * Read side of AI usage accounting. Deliberately knows nothing about model
 * prices: every `LlmUsage` row already carries the cost it was written with
 * (`costMicroUsd`, computed by @repo/ai's `usageCost` at call time), so
 * summing here is just arithmetic over stored numbers. That's what keeps a
 * later price edit from retroactively changing what last month cost — and
 * what keeps @repo/db free of a dependency on @repo/ai, which depends on
 * @repo/billing, which depends on this package.
 */

/** One model's usage over a window. */
export type ModelUsageTotals = {
  model: string;
  calls: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  costMicroUsd: number;
  /** Calls priced at the fallback rate because the model has no entry in
   * MODEL_PRICES — the cost above is an upper bound for those. */
  estimatedCalls: number;
};

export type UsageCostSummary = {
  from: Date;
  to: Date;
  calls: number;
  totalTokens: number;
  costMicroUsd: number;
  /** Total calls priced at the fallback rate, across every model. */
  estimatedCalls: number;
  /** Per-model totals, most expensive first. */
  byModel: ModelUsageTotals[];
};

/** One profile's usage totals over a window. */
export type ProfileUsageTotals = {
  profileId: string;
  calls: number;
  totalTokens: number;
  costMicroUsd: number;
};

/**
 * Aggregate every profile's LLM usage in a window, grouped by model — the
 * numbers behind "what did this month's AI actually cost us", which raw token
 * totals can't answer once more than one model is in play.
 *
 * Not per-user: this is an operator view (see /admin/billing). A single
 * profile's usage is read straight off `getEntitlements`/the billing page,
 * which stay denominated in tokens because that's what the plan sells.
 */
export async function getUsageCostSummary(range: {
  from: Date;
  to: Date;
}): Promise<UsageCostSummary> {
  const where = { createdAt: { gte: range.from, lt: range.to } };

  const [grouped, estimatedByModel] = await Promise.all([
    prisma.llmUsage.groupBy({
      by: ["model"],
      where,
      _count: { _all: true },
      _sum: {
        inputTokens: true,
        cachedInputTokens: true,
        outputTokens: true,
        reasoningTokens: true,
        totalTokens: true,
        costMicroUsd: true,
      },
    }),
    prisma.llmUsage.groupBy({
      by: ["model"],
      where: { ...where, costEstimated: true },
      _count: { _all: true },
    }),
  ]);

  const estimatedFor = new Map(estimatedByModel.map((row) => [row.model, row._count._all]));

  const byModel: ModelUsageTotals[] = grouped
    .map((row) => ({
      model: row.model,
      calls: row._count._all,
      inputTokens: row._sum.inputTokens ?? 0,
      cachedInputTokens: row._sum.cachedInputTokens ?? 0,
      outputTokens: row._sum.outputTokens ?? 0,
      reasoningTokens: row._sum.reasoningTokens ?? 0,
      totalTokens: row._sum.totalTokens ?? 0,
      // Null only for rows written before cost accounting existed; every call
      // since carries a cost, falling back to a pessimistic rate rather than
      // to nothing when a model is missing from MODEL_PRICES.
      costMicroUsd: row._sum.costMicroUsd ?? 0,
      estimatedCalls: estimatedFor.get(row.model) ?? 0,
    }))
    .sort((a, b) => b.costMicroUsd - a.costMicroUsd);

  return {
    from: range.from,
    to: range.to,
    calls: byModel.reduce((sum, row) => sum + row.calls, 0),
    totalTokens: byModel.reduce((sum, row) => sum + row.totalTokens, 0),
    costMicroUsd: byModel.reduce((sum, row) => sum + row.costMicroUsd, 0),
    estimatedCalls: byModel.reduce((sum, row) => sum + row.estimatedCalls, 0),
    byModel,
  };
}

/**
 * Aggregate every profile's LLM usage in a window, grouped by profile —
 * the per-user sibling of `getUsageCostSummary`'s per-model view. Each
 * profile's tier is a fixed price for a fixed credit allotment (see
 * @repo/billing's plans.ts), so a heavy profile's actual provider cost can
 * exceed what they pay; this is what `/admin/users/[userId]` and the
 * "Cost this month" column on `/admin/users` compare against their
 * subscribed tier's price.
 *
 * Sorted most-expensive-first.
 */
export async function getUsageCostByProfile(range: {
  from: Date;
  to: Date;
}): Promise<ProfileUsageTotals[]> {
  const grouped = await prisma.llmUsage.groupBy({
    by: ["profileId"],
    // profileId is nullable (a call with no Profile to charge, e.g. admin
    // hero-image generation) — those rows aren't any user's usage, so a
    // per-profile breakdown excludes them rather than reporting a "null"
    // profile.
    where: { createdAt: { gte: range.from, lt: range.to }, profileId: { not: null } },
    _count: { _all: true },
    _sum: { totalTokens: true, costMicroUsd: true },
  });

  return grouped
    .filter((row): row is typeof row & { profileId: string } => row.profileId !== null)
    .map((row) => ({
      profileId: row.profileId,
      calls: row._count._all,
      totalTokens: row._sum.totalTokens ?? 0,
      costMicroUsd: row._sum.costMicroUsd ?? 0,
    }))
    .sort((a, b) => b.costMicroUsd - a.costMicroUsd);
}

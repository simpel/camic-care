import { prisma } from "../index";

/**
 * Read side of LLM usage accounting. Deliberately knows nothing about model
 * prices: every `LlmUsage` row already carries the cost it was written with
 * (`costMicroUsd`, computed by @repo/ai's `usageCostMicroUsd` at call time),
 * so summing here is just arithmetic over stored numbers. That's what keeps a
 * later price edit from retroactively changing what last month cost — and
 * what keeps @repo/db free of a dependency on @repo/ai, which depends on
 * @repo/billing, which depends on this package.
 */

/** One model's usage over a window. `costMicroUsd` is null when *no* row for
 * that model carried a cost (the model isn't in the pricing table), and a
 * partial sum when only some did — `unpricedCalls` says which. */
export type ModelUsageTotals = {
  model: string;
  calls: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  costMicroUsd: number | null;
  /** Calls whose cost couldn't be modeled, so the cost above understates. */
  unpricedCalls: number;
};

export type UsageCostSummary = {
  from: Date;
  to: Date;
  calls: number;
  totalTokens: number;
  costMicroUsd: number;
  /** Total calls with no modeled cost, across every model. */
  unpricedCalls: number;
  /** Per-model totals, most expensive first (unpriced models sort last). */
  byModel: ModelUsageTotals[];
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

  const [grouped, unpricedByModel] = await Promise.all([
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
      where: { ...where, costMicroUsd: null },
      _count: { _all: true },
    }),
  ]);

  const unpricedFor = new Map(unpricedByModel.map((row) => [row.model, row._count._all]));

  const byModel: ModelUsageTotals[] = grouped
    .map((row) => ({
      model: row.model,
      calls: row._count._all,
      inputTokens: row._sum.inputTokens ?? 0,
      cachedInputTokens: row._sum.cachedInputTokens ?? 0,
      outputTokens: row._sum.outputTokens ?? 0,
      reasoningTokens: row._sum.reasoningTokens ?? 0,
      totalTokens: row._sum.totalTokens ?? 0,
      // Prisma sums a nullable column to null only when every row is null,
      // which is exactly the "this model has no price" case.
      costMicroUsd: row._sum.costMicroUsd,
      unpricedCalls: unpricedFor.get(row.model) ?? 0,
    }))
    .sort((a, b) => (b.costMicroUsd ?? -1) - (a.costMicroUsd ?? -1));

  return {
    from: range.from,
    to: range.to,
    calls: byModel.reduce((sum, row) => sum + row.calls, 0),
    totalTokens: byModel.reduce((sum, row) => sum + row.totalTokens, 0),
    costMicroUsd: byModel.reduce((sum, row) => sum + (row.costMicroUsd ?? 0), 0),
    unpricedCalls: byModel.reduce((sum, row) => sum + row.unpricedCalls, 0),
    byModel,
  };
}

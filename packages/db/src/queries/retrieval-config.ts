import { prisma } from "../index";
import type { RetrievalConfig } from "../index";

/**
 * Candidate-generation config, and the audit trail of every change to it.
 *
 * This is the half of the old suggestion policy that genuinely is tunable:
 * `minMatchSimilarity` decides which of the techniques we can find are worth
 * showing, and that question has a ground truth — 53 labelled retrieval cases
 * with known-acceptable answers. Sweeping a bar against labelled data is
 * ordinary supervised tuning, so the nightly job that does it survived the
 * gate's removal.
 *
 * What did not survive is the *other* bar the same job used to move: the one a
 * turn had to clear for an offer to be considered at all. Nothing labelled can
 * calibrate that, because whether to interrupt someone is not a retrieval
 * question — it is now a policy decision over a state vector, learned from
 * outcomes rather than swept against cases.
 */

export const RETRIEVAL_CONFIG_ID = "default";

/** Reads the single row, creating it if a fresh database has none — so search
 * never has to handle a null config. */
export async function getRetrievalConfig(): Promise<RetrievalConfig> {
  const existing = await prisma.retrievalConfig.findUnique({
    where: { id: RETRIEVAL_CONFIG_ID },
  });
  if (existing) return existing;
  return prisma.retrievalConfig.upsert({
    where: { id: RETRIEVAL_CONFIG_ID },
    create: { id: RETRIEVAL_CONFIG_ID },
    update: {},
  });
}

export type UpdateRetrievalConfigInput = Partial<
  Pick<
    RetrievalConfig,
    "minMatchSimilarity" | "maxResults" | "useUnreviewedCues" | "embeddingModelId"
  >
>;

/**
 * The only write path. Bumps `version`, which is what makes a config change
 * visible against the decisions taken under it — `/admin/decisions` warns when
 * more than one version appears in a window, because a single rate mixing two
 * regimes is a number that means nothing.
 *
 * `updatedBy` is a `User.id` or a `"cron:"`-prefixed sentinel. Callers writing
 * more than one field must do it in one call: two writes would bump the version
 * twice and make one job's run look like two regimes.
 */
export async function updateRetrievalConfig(
  input: UpdateRetrievalConfigInput,
  updatedBy?: string,
): Promise<RetrievalConfig> {
  return prisma.retrievalConfig.update({
    where: { id: RETRIEVAL_CONFIG_ID },
    data: { ...input, updatedBy: updatedBy ?? null, version: { increment: 1 } },
  });
}

export type RetrievalConfigAdjustmentRow = {
  id: string;
  runId: string | null;
  field: string;
  fromValue: number;
  toValue: number;
  recommendedValue: number;
  applied: boolean;
  reason: string;
  configVersionBefore: number;
  configVersionAfter: number | null;
  createdAt: Date;
};

/** Every adjustment the nightly job reached, applied or held back, newest
 * first. The held-back rows are the point of the table: `recommendedValue`
 * beside `toValue` is where the guardrails are visible, and a large same-signed
 * gap several nights running is the signal that the band itself needs a
 * human. */
export async function listRetrievalConfigAdjustments(
  limit = 25,
): Promise<RetrievalConfigAdjustmentRow[]> {
  return prisma.retrievalConfigAdjustment.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

/**
 * The most recent applied adjustment, together with every applied row from the
 * same run — so reverting restores the whole run's change in one write rather
 * than half of it.
 *
 * Empty when nothing has been auto-applied yet, which the revert path reports
 * as "nothing to revert" rather than as a failure.
 */
export async function lastAppliedRetrievalCalibration(): Promise<RetrievalConfigAdjustmentRow[]> {
  const newest = await prisma.retrievalConfigAdjustment.findFirst({
    where: { applied: true },
    orderBy: { createdAt: "desc" },
    select: { runId: true, id: true },
  });
  if (!newest) return [];

  if (!newest.runId) {
    const single = await prisma.retrievalConfigAdjustment.findUnique({
      where: { id: newest.id },
    });
    return single ? [single] : [];
  }

  return prisma.retrievalConfigAdjustment.findMany({
    where: { applied: true, runId: newest.runId },
    orderBy: { createdAt: "desc" },
  });
}

import { prisma } from "../index";
import type { PolicyConfig, PolicyKind, PolicyStatus, Prisma } from "../index";

/**
 * The decision layer's safety and cost limits, and the versioned policies that
 * run inside them.
 *
 * Split from the retrieval config on purpose (see `./retrieval-config.ts`).
 * The line is that retrieval quality has a ground truth to be tuned against and
 * this does not: how many times a day it is acceptable to interrupt someone,
 * and which techniques may be surfaced unprompted, are decisions rather than
 * optima. So nothing auto-tunes anything in here — it changes by migration,
 * with the single exception of `learningEnabled`, which is a switch and exists
 * so a trained policy can be frozen without a deploy.
 */

export const POLICY_CONFIG_ID = "default";

/** Reads the single row, creating it if a fresh database has none yet — so the
 * decision layer never has to handle a null config. */
export async function getPolicyConfig(): Promise<PolicyConfig> {
  const existing = await prisma.policyConfig.findUnique({ where: { id: POLICY_CONFIG_ID } });
  if (existing) return existing;
  return prisma.policyConfig.upsert({
    where: { id: POLICY_CONFIG_ID },
    create: { id: POLICY_CONFIG_ID },
    update: {},
  });
}

/** Turns the learner on or off. The only field here a human changes without a
 * migration, and the only reason it is a column rather than a constant: an
 * unexpectedly bad policy has to be stoppable in the time it takes to click,
 * not in the time it takes to deploy. */
export async function setLearningEnabled(
  enabled: boolean,
  updatedBy: string,
): Promise<PolicyConfig> {
  return prisma.policyConfig.update({
    where: { id: POLICY_CONFIG_ID },
    data: { learningEnabled: enabled, updatedBy, version: { increment: 1 } },
  });
}

export type ActivePolicy = {
  id: string;
  kind: PolicyKind;
  featureSpecVersion: number;
  rewardVersion: number;
  params: Prisma.JsonValue;
};

/**
 * The policy currently in service.
 *
 * Null is a real answer, not an error: a database whose seed has not run has no
 * active policy, and the caller decides what that means (`execute.ts` treats it
 * as an unavailable turn rather than inventing a default, on the same reasoning
 * as an unreadable config — guessing would either offer on no evidence or
 * silently disable the feature).
 */
export async function getActivePolicy(): Promise<ActivePolicy | null> {
  return prisma.policyVersion.findFirst({
    where: { status: "active" },
    orderBy: { activatedAt: "desc" },
    select: {
      id: true,
      kind: true,
      featureSpecVersion: true,
      rewardVersion: true,
      params: true,
    },
  });
}

export type PolicyVersionSummary = {
  id: string;
  kind: PolicyKind;
  status: PolicyStatus;
  featureSpecVersion: number;
  rewardVersion: number;
  trainedRows: number;
  opeEstimate: number | null;
  opeStdErr: number | null;
  activatedAt: Date | null;
  retiredAt: Date | null;
  notes: string;
  createdAt: Date;
};

/** Version history, newest first — what `/admin/decisions` reads. */
export async function listPolicyVersions(limit = 25): Promise<PolicyVersionSummary[]> {
  return prisma.policyVersion.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      kind: true,
      status: true,
      featureSpecVersion: true,
      rewardVersion: true,
      trainedRows: true,
      opeEstimate: true,
      opeStdErr: true,
      activatedAt: true,
      retiredAt: true,
      notes: true,
      createdAt: true,
    },
  });
}

/**
 * Promotes a shadow policy, retiring whatever was in service.
 *
 * One transaction, so there is never a moment with two active policies or
 * none. Retiring rather than deleting is what makes a revert a single write and
 * keeps every decision point's `policyVersionId` resolvable forever — a
 * decision read back against parameters that no longer exist would be
 * uninterpretable.
 */
export async function activatePolicyVersion(input: {
  policyVersionId: string;
  at: Date;
}): Promise<void> {
  await prisma.$transaction([
    prisma.policyVersion.updateMany({
      where: { status: "active", id: { not: input.policyVersionId } },
      data: { status: "retired", retiredAt: input.at },
    }),
    prisma.policyVersion.update({
      where: { id: input.policyVersionId },
      data: { status: "active", activatedAt: input.at },
    }),
  ]);
}

/**
 * Rolls back to the most recently retired policy.
 *
 * Marks the current one `reverted` rather than `retired`, so the history
 * records that a human stopped it rather than that it was superseded — those
 * are different facts about the same row, and only one of them is a reason to
 * distrust the next candidate that looks like it.
 *
 * Returns the version now in service, or null when there is nothing to roll
 * back to.
 */
export async function revertToPreviousPolicy(at: Date): Promise<string | null> {
  const previous = await prisma.policyVersion.findFirst({
    where: { status: "retired" },
    orderBy: { retiredAt: "desc" },
    select: { id: true },
  });
  if (!previous) return null;

  await prisma.$transaction([
    prisma.policyVersion.updateMany({
      where: { status: "active" },
      data: { status: "reverted", retiredAt: at },
    }),
    prisma.policyVersion.update({
      where: { id: previous.id },
      data: { status: "active", activatedAt: at, retiredAt: null },
    }),
  ]);
  return previous.id;
}

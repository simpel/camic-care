import { prisma } from "../../src/index";

/**
 * Bootstraps the decision layer's two config rows and its starting policy.
 *
 * **Create-if-missing, never overwrite** — the same stance `seedModelPresets`
 * takes, and for the same reason. `RetrievalConfig.minMatchSimilarity` is moved
 * nightly by the calibration job, and `PolicyConfig.learningEnabled` may have
 * been switched off by a human because a policy was behaving badly. Reverting
 * either on a reseed would silently change what people are shown, or silently
 * restart a learner someone deliberately stopped. That is a different kind of
 * act from reverting technique copy to canonical, which is what the content
 * seeders exist to do.
 *
 * No field values are passed for the config rows: every default lives in
 * `schema.prisma`, so there is no second place for them to drift out of sync.
 * The migration inserts these rows too, so a deployed database already has
 * them — this covers a locally reset one.
 */
export async function seedDecisionLayer(): Promise<void> {
  const retrieval = await prisma.retrievalConfig.findUnique({
    where: { id: "default" },
    select: { id: true, version: true },
  });
  if (retrieval) {
    console.log(`  retrieval config exists (v${retrieval.version}) — leaving it untouched.`);
  } else {
    await prisma.retrievalConfig.create({ data: { id: "default" } });
    console.log("  created retrieval config");
  }

  const policy = await prisma.policyConfig.findUnique({
    where: { id: "default" },
    select: { id: true, version: true },
  });
  if (policy) {
    console.log(`  policy config exists (v${policy.version}) — leaving it untouched.`);
  } else {
    await prisma.policyConfig.create({ data: { id: "default" } });
    console.log("  created policy config");
  }

  // The starting policy: an uninformative prior, deliberately not a
  // reconstruction of the thresholds this replaced. Reproducing them would
  // bias the first weeks of data toward confirming the very behaviour being
  // replaced; what keeps a near-balanced start safe is the daily budget and
  // the tier floor, not the prior.
  const active = await prisma.policyVersion.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (active) {
    console.log(`  active policy exists (${active.id}) — leaving it untouched.`);
    return;
  }

  const created = await prisma.policyVersion.create({
    data: {
      id: "policy_version_uninformative_seed",
      kind: "fixed",
      featureSpecVersion: 1,
      rewardVersion: 1,
      params: { weights: {} },
      status: "active",
      activatedAt: new Date(),
      notes:
        "Uninformative prior. Every arm is scored equally, so action selection is " +
        "near-balanced and shaped only by the hard guardrails — the standard cold " +
        "start for a bandit, and what makes the first weeks of data informative " +
        "rather than a confirmation of the thresholds this replaced.",
    },
    select: { id: true },
  });
  console.log(`  created starting policy ${created.id}`);
}

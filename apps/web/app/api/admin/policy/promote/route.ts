import {
  activatePolicyVersion,
  getPolicyConfig,
  listPolicyVersions,
} from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Puts a shadow policy into service by hand.
 *
 * The deliberate override: the nightly rule refuses on thin evidence, and
 * sometimes the right answer is to serve a candidate anyway — the first trained
 * policy, most obviously, which by definition has no promoted predecessor to
 * beat by a margin. So this exists, and it checks less than the cron does.
 *
 * What it will not do is skip the version check. A policy fitted under a
 * different feature specification multiplies vectors of the wrong shape, and
 * serving one is not a judgement call an admin gets to make — it produces
 * scores that mean nothing, silently, on every turn.
 */
export async function POST(request: Request) {
  let adminUserId: string;
  try {
    adminUserId = (await requireAdmin()).user.id;
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  let policyVersionId: unknown;
  try {
    ({ policyVersionId } = (await request.json()) as { policyVersionId?: unknown });
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (typeof policyVersionId !== "string" || !policyVersionId) {
    return Response.json({ error: "policyVersionId is required" }, { status: 400 });
  }

  const [config, versions] = await Promise.all([getPolicyConfig(), listPolicyVersions(100)]);
  const target = versions.find((version) => version.id === policyVersionId);
  if (!target) {
    return Response.json({ error: "No such policy version" }, { status: 404 });
  }
  if (target.status === "active") {
    return Response.json({ error: "Already in service" }, { status: 409 });
  }
  if (
    target.featureSpecVersion !== config.featureSpecVersion ||
    target.rewardVersion !== config.rewardVersion
  ) {
    return Response.json(
      {
        error:
          `Refused: fitted under feature spec ${target.featureSpecVersion} / reward ` +
          `${target.rewardVersion}, configuration asks for ${config.featureSpecVersion} / ` +
          `${config.rewardVersion}.`,
      },
      { status: 409 },
    );
  }

  await activatePolicyVersion({ policyVersionId, at: new Date() });
  console.log(
    `[admin/policy/promote] ${policyVersionId} activated by ${adminUserId} ` +
      `(was ${target.status})`,
  );

  return Response.json({ activated: policyVersionId, previousStatus: target.status });
}

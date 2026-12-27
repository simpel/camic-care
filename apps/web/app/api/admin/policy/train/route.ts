import { runPolicyTraining } from "@/src/features/api/cron/policy-training/train";
import { requireAdmin } from "@/lib/require-admin";

/**
 * "Train now" — the same function the nightly cron calls, deliberately.
 *
 * The precedent is `POST /api/admin/evals/retrieval/run`, which shares
 * `runAndPersistRetrievalEval` with its own cron for the same reason: a button
 * that measured something subtly different from the unattended job would make
 * the job harder to trust rather than easier. It writes the same
 * `PolicyTrainingRun` row, applies the same refusals, and can promote — so
 * this is not a dry run, and `learningEnabled` is the switch that decides
 * whether it can change what people are served.
 */
export const maxDuration = 300;

export async function POST() {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  try {
    const result = await runPolicyTraining();
    return Response.json(result);
  } catch (err) {
    console.error("[admin/policy/train] failed", err);
    return Response.json({ error: "Training failed" }, { status: 500 });
  }
}

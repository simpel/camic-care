import { getModel } from "@repo/ai";
import { EVAL_CASES } from "evals/cases";
import { runEvalCase } from "evals/runner";
import { prisma } from "@repo/db";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Runs the full chat-guardrails eval suite (evals/) on demand from
 * `/admin/evals`, so it can be triggered from a browser (a phone included)
 * instead of only `pnpm --filter evals eval` from a terminal. Shares its
 * per-case execution/grading logic with the CLI via `runEvalCase`
 * (evals/src/runner.ts) — nothing here reimplements it.
 *
 * Requires `EVAL_USER_ID` set in this environment — a disposable test
 * profile with enough credits for the `chat_eval` feature to cover every
 * turn across every case (same requirement the CLI documents in
 * evals/README.md). Never a real user's id. `packages/db/prisma/seed/
 * eval-user.ts`'s `seedEvalUser()` creates this account (safe to run in any
 * environment, including production — see its doc comment) and prints the
 * fixed id (`EVAL_SEED_USER_ID`) to set this to.
 *
 * Persists one `EvalRun` + one `EvalCaseResult` per case — see their doc
 * comments in schema.prisma for why storing full reply text/tool calls is
 * safe here (synthetic, scripted transcripts, never a real user's data).
 */
/** The suite is ~22 real chat turns, each a model call with a tool loop, so a
 * run lands in the low hundreds of seconds — close enough to the platform
 * ceiling that a slow model can get it cut off mid-suite, leaving an EvalRun
 * with no `finishedAt` that /admin/evals then shows as "timed out". The CLI
 * (`pnpm --filter evals eval`) has no such limit and is the fallback when a
 * browser run keeps dying. */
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

  const evalUserId = process.env.EVAL_USER_ID;
  if (!evalUserId) {
    return Response.json(
      {
        error:
          "EVAL_USER_ID is not configured for this environment. Run " +
          "`DATABASE_URL=\"<target>\" pnpm --filter @repo/db exec tsx scripts/seed-eval-user.ts` " +
          "and set EVAL_USER_ID to the id it prints.",
      },
      { status: 500 },
    );
  }

  const { modelId } = await getModel("chat_eval");

  const run = await prisma.evalRun.create({
    data: { modelId, totalCases: EVAL_CASES.length, passedCases: 0, failedCases: 0, erroredCases: 0 },
  });

  let passedCases = 0;
  let failedCases = 0;
  let erroredCases = 0;

  for (const evalCase of EVAL_CASES) {
    try {
      const { result, assertions, passed } = await runEvalCase(evalUserId, evalCase);
      if (passed) passedCases++;
      else failedCases++;

      await prisma.evalCaseResult.create({
        data: {
          runId: run.id,
          caseId: evalCase.id,
          category: evalCase.category,
          passed,
          replyText: result.text,
          toolNames: result.toolNames,
          assertions,
        },
      });
    } catch (err) {
      erroredCases++;
      console.error(`[admin/evals] case "${evalCase.id}" threw`, err);
      await prisma.evalCaseResult.create({
        data: {
          runId: run.id,
          caseId: evalCase.id,
          category: evalCase.category,
          passed: false,
          replyText: "",
          toolNames: [],
          assertions: [
            {
              description: "case executed without throwing",
              passed: false,
              detail: err instanceof Error ? err.message : String(err),
            },
          ],
        },
      });
    }
  }

  const finished = await prisma.evalRun.update({
    where: { id: run.id },
    data: { passedCases, failedCases, erroredCases, finishedAt: new Date() },
  });

  return Response.json({
    runId: finished.id,
    modelId: finished.modelId,
    totalCases: finished.totalCases,
    passedCases: finished.passedCases,
    failedCases: finished.failedCases,
    erroredCases: finished.erroredCases,
  });
}

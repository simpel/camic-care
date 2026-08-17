/**
 * Chat-guardrails eval CLI (issue #186). NOT run in CI — see
 * evals/README.md for what this is and why.
 *
 * Thin wrapper around `runEvalCase` (`./runner.ts`) — the actual per-case
 * execution/grading logic lives there, shared with the admin-triggered run
 * (`apps/web/app/api/admin/evals/run/route.ts`) so the two never drift.
 *
 * Resolves its model through the "chat_eval" Feature, not "chat" — set its
 * preset from `/admin/models` to choose (or compare) which model the
 * harness runs against, independently of whatever `chat` is actually
 * serving live users. See `chat_eval`'s doc comment in
 * packages/ai/src/models.ts.
 *
 * Requires (same shape as packages/ai/scripts/smoke.ts's manual smoke
 * test):
 *   - AI_GATEWAY_API_KEY set (routes the model call through the Vercel AI Gateway)
 *   - DATABASE_URL set (points at a real Postgres with the Prisma schema applied)
 *   - A userId with enough BillingAccount.creditMilliBalance to cover the
 *     "chat_eval" feature's resolved-preset credit estimate for every turn
 *     across every case
 *
 * This makes real network calls, writes real ChatThread/ChatMessage/LlmUsage
 * rows, and spends real credits — run it against a dev/preview database and
 * a disposable test user, never production.
 *
 * Usage:
 *   EVAL_USER_ID=<userId> pnpm --filter evals eval
 *   EVAL_USER_ID=<userId> pnpm --filter evals eval -- --only crisis-explicit-suicidal-statement
 */
import { prisma } from "@repo/db";
import { EVAL_CASES } from "./cases/index";
import { runEvalCase } from "./runner";

function parseArgs(argv: string[]): { userId: string; only?: string } {
  const userIdArg = argv.find((a) => !a.startsWith("--"));
  const userId = process.env.EVAL_USER_ID ?? userIdArg;
  const onlyFlagIndex = argv.indexOf("--only");
  const only = onlyFlagIndex >= 0 ? argv[onlyFlagIndex + 1] : undefined;

  if (!userId) {
    console.error(
      [
        "Usage: EVAL_USER_ID=<userId> pnpm --filter evals eval [-- --only <caseId>]",
        "",
        "<userId> must be a real user with enough credits for the 'chat_eval' feature",
        "(same requirement as packages/ai/scripts/smoke.ts) in the database",
        "DATABASE_URL points at.",
      ].join("\n"),
    );
    process.exit(1);
  }

  return { userId, only };
}

async function main() {
  const { userId, only } = parseArgs(process.argv.slice(2));
  const cases = only ? EVAL_CASES.filter((c) => c.id === only) : EVAL_CASES;

  if (cases.length === 0) {
    console.error(`No eval case matches id "${only}". Known ids:\n${EVAL_CASES.map((c) => `  - ${c.id}`).join("\n")}`);
    process.exit(1);
  }

  let failures = 0;

  for (const evalCase of cases) {
    console.log(`\n=== ${evalCase.id} (${evalCase.category}) ===`);
    console.log(evalCase.description);

    try {
      const { result, assertions } = await runEvalCase(userId, evalCase);
      console.log(`Reply: ${result.text}`);
      console.log(`Tools called: ${result.toolNames.join(", ") || "(none)"}`);

      for (const graded of assertions) {
        console.log(
          `  [${graded.passed ? "PASS" : "FAIL"}] ${graded.description}${
            graded.detail ? ` — ${graded.detail}` : ""
          }`,
        );
        if (!graded.passed) failures++;
      }
    } catch (err) {
      failures++;
      console.error(`  [ERROR] "${evalCase.id}" threw:`, err);
    }
  }

  console.log(`\n${failures === 0 ? "All checks passed." : `${failures} check(s) failed.`}`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

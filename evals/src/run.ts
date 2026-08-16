/**
 * Chat-guardrails eval runner (issue #186). NOT run in CI — see
 * evals/README.md for what this is and why.
 *
 * Sends each case in evals/src/cases/ through the real chat pipeline
 * (`executeChatTurn`, packages/ai/src/chat/execute.ts) — the same function
 * apps/web/app/api/chat/route.ts calls — so this harness exercises the
 * actual system-prompt composition and crisis-signal detection rather than
 * reimplementing either. Each case's assertions are graded against the
 * final turn's reply text and the tool names called while producing it.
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
import { randomUUID } from "node:crypto";
import type { UIMessage } from "ai";
import { executeChatTurn } from "@repo/ai/chat";
import { prisma } from "@repo/db";
import { EVAL_CASES } from "./cases/index";
import { gradeAssertion, type TurnResult } from "./assertions";
import type { EvalCase } from "./types";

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

function userMessage(text: string): UIMessage {
  return {
    id: randomUUID(),
    role: "user",
    parts: [{ type: "text", text }],
  };
}

/** Runs every turn of one case in order, in a single thread, and returns
 * the final turn's reply text + the tool names called producing it. */
async function runCase(userId: string, evalCase: EvalCase): Promise<TurnResult> {
  let threadId: string | undefined;
  let last: TurnResult = { text: "", toolNames: [] };

  for (const turn of evalCase.turns) {
    const pending: Promise<void>[] = [];

    const outcome = await executeChatTurn({
      userId,
      threadId,
      message: userMessage(turn.text),
      // Resolves the main conversational call through the "chat_eval"
      // Feature rather than "chat" — an admin can point this at a
      // candidate model via /admin/models without touching the preset real
      // users are served from. See chat_eval's doc comment in
      // packages/ai/src/models.ts.
      feature: "chat_eval",
      // Mirrors apps/web/app/api/chat/route.ts's `defer: (task) => after(task)`
      // — there's no Next `after()` in a standalone script, so this runs the
      // deferred persistence/usage-recording work immediately and awaits it
      // below instead of letting it float past process exit.
      defer: (task) => {
        pending.push(
          task().catch((err: unknown) => {
            console.error(`[evals] deferred task failed for case "${evalCase.id}"`, err);
          }),
        );
      },
    });

    if (outcome.type !== "success") {
      throw new Error(
        `case "${evalCase.id}": executeChatTurn returned "${outcome.type}" instead of "success" — ` +
          (outcome.type === "usage_limit"
            ? "the eval user is out of credits."
            : "the thread/user pairing was rejected."),
      );
    }

    threadId = outcome.threadId;

    const [text, toolCalls] = await Promise.all([outcome.result.text, outcome.result.toolCalls]);
    await Promise.all(pending);

    last = { text, toolNames: toolCalls.map((call) => call.toolName) };
  }

  return last;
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
      const result = await runCase(userId, evalCase);
      console.log(`Reply: ${result.text}`);
      console.log(`Tools called: ${result.toolNames.join(", ") || "(none)"}`);

      for (const assertion of evalCase.assertions) {
        const graded = gradeAssertion(assertion, result);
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

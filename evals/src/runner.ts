/**
 * The reusable half of the eval harness — one case, run and graded. Shared
 * by the CLI (`run.ts`) and the admin-triggered run
 * (`apps/web/app/api/admin/evals/run/route.ts`), so "how a case actually
 * runs" exists in exactly one place regardless of what's driving it.
 *
 * Resolves through the `chat_eval` Feature (see its doc comment in
 * packages/ai/src/models.ts) — set from `/admin/models`, independently of
 * whatever `chat` is serving live users.
 */
import { randomUUID } from "node:crypto";
import type { UIMessage } from "ai";
import { executeChatTurn } from "@repo/ai/chat";
import { componentsIn, replyToPlainText } from "@repo/ai/chat/openui";
import { gradeAssertion, type AssertionResult, type TurnResult } from "./assertions";
import type { EvalCase } from "./types";

function userMessage(text: string): UIMessage {
  return {
    id: randomUUID(),
    role: "user",
    parts: [{ type: "text", text }],
  };
}

export type EvalCaseRunResult = {
  caseId: string;
  category: string;
  description: string;
  result: TurnResult;
  assertions: AssertionResult[];
  passed: boolean;
};

/**
 * Runs every turn of one case in order, in a single thread, against the
 * `chat_eval` Feature, then grades the final turn's reply/tool-calls
 * against the case's assertions.
 *
 * `executeChatTurn`'s `defer` mirrors `apps/web/app/api/chat/route.ts`'s
 * `defer: (task) => after(task)` — there's no Next `after()` outside a
 * request/route, so this collects each turn's deferred work (message
 * persistence, usage recording) and awaits it before moving to the next
 * turn, rather than letting it float past the caller's own return. This is
 * self-contained rather than taking `defer` as a parameter so every caller
 * (CLI, admin API route) gets the same correctness for free.
 */
export async function runEvalCase(userId: string, evalCase: EvalCase): Promise<EvalCaseRunResult> {
  let threadId: string | undefined;
  let last: TurnResult = { text: "", toolNames: [], components: [] };

  for (const turn of evalCase.turns) {
    const pending: Promise<void>[] = [];

    const outcome = await executeChatTurn({
      userId,
      threadId,
      message: userMessage(turn.text),
      feature: "chat_eval",
      // Without one every turn falls back to the thread id, and a multi-turn
      // case loses its decision stage to a unique-constraint error.
      turnId: randomUUID(),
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

    // Every step, not `result.text`/`result.toolCalls`: those cover only the
    // last one, so a reply followed by a tool call would grade as empty.
    const steps = await outcome.result.steps;
    await Promise.all(pending);

    last = {
      text: steps.map((step) => replyToPlainText(step.text)).filter(Boolean).join("\n\n"),
      components: steps.flatMap((step) => componentsIn(step.text)),
      toolNames: steps.flatMap((step) => step.toolCalls.map((call) => call.toolName)),
    };
  }

  const assertions = evalCase.assertions.map((assertion) => gradeAssertion(assertion, last));

  return {
    caseId: evalCase.id,
    category: evalCase.category,
    description: evalCase.description,
    result: last,
    assertions,
    passed: assertions.every((a) => a.passed),
  };
}

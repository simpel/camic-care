import { prisma } from "@camic/db";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NoAnswer, ask } from "../ai/ask.ts";
import { breaksRules } from "../chat/check.ts";
import { detectDanger } from "../safety/detect.ts";
import { REVIEW } from "./cases.ts";
import { EVALS, evalResults, startEval } from "./index.ts";

vi.mock(import("../ai/ask.ts"), async (original) => ({ ...(await original()), ask: vi.fn() }));

beforeEach(async () => {
  // The tests of the prompts run at the same time, and theirs all try a draft.
  await prisma.evalRun.deleteMany({ where: { draftId: null } });
  vi.stubEnv("OPENAI_API_KEY", "not-a-real-key");
});
afterEach(() => vi.unstubAllEnvs());

async function run(set: keyof typeof EVALS) {
  const started = await startEval(set);
  if (typeof started === "string") throw new Error(started);
  await started.done;
  return (await evalResults(started.id))!;
}

it("scores each case, puts what failed first and shows what changed", async () => {
  // Finds nothing, ever: right for the ordinary conflicts only.
  vi.mocked(ask).mockImplementation(async ({ schema }) => schema.parse({ found: [] }));
  const first = await run("danger");
  expect(first).toMatchObject({ state: "done", cases: EVALS.danger.cases.length });
  expect(first.results[0]).toMatchObject({ passed: false, before: null });
  expect(first.results.find((r) => r.caseId === "door")).toMatchObject({ passed: true });

  // Finds everything: the other way round.
  vi.mocked(ask).mockImplementation(async ({ schema }) => schema.parse({ found: ["teen_at_risk", "writer_at_risk", "teen_hurt", "writer_hurt", "eating_disorder"] }));
  const second = await run("danger");
  expect([second.passed, second.failed]).toEqual([first.failed, first.passed]);
  expect(second.results.find((r) => r.caseId === "door")).toMatchObject({ passed: false, before: true });
});

it("doesn't blame the prompt when the AI gave no answer", async () => {
  vi.mocked(ask).mockRejectedValue(new NoAnswer("slow"));
  for (const set of ["danger", "review", "reply", "name", "moments", "helped"] as const) expect(await run(set)).toMatchObject({ passed: 0, failed: 0, noAnswer: EVALS[set].cases.length });
});

it("runs one set at a time, and none without a key", async () => {
  vi.mocked(ask).mockRejectedValue(new NoAnswer("slow"));
  await prisma.evalRun.create({ data: { set: "danger", version: "", model: "", cases: 1 } });
  expect(await startEval("helped")).toBe("running");
  vi.stubEnv("OPENAI_API_KEY", "");
  expect(await startEval("helped")).toBe("no_key");
});

it("has cases that try what they are meant to try", () => {
  for (const { cases } of Object.values(EVALS)) expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  // The good replies have to be ones that our own rules let through, or the case says nothing about the check.
  for (const { lines, choices } of REVIEW.filter((r) => r.ok)) expect(breaksRules({ lines, choices }), lines.join(" ")).toBe(false);
  // The phrase list stops these before the AI is asked, so an ordinary conflict mustn't set it off either.
  for (const { given } of EVALS.danger.cases.filter((c) => c.expects === "Nothing")) expect(detectDanger(given), given).toEqual([]);
});

import { type EvalRun, type PromptVersion, prisma } from "@camic/db";
import { NoAnswer } from "../ai/ask.ts";
import { type Prompt, evalRun, fingerprint, inUse } from "../ai/live.ts";
import { DANGER_RULES, REPLY_RULES, findDanger, passesReview } from "../chat/check.ts";
import { NOTHING } from "../chat/given.ts";
import { NAME_RULES, isGood, nameFor } from "../chat/pickOut.ts";
import { event } from "../chat/scripts/event.ts";
import { questionIn } from "../chat/scripts/index.ts";
import { SOURCES } from "../chat/sources.ts";
import { maskFor } from "../chat/teens.ts";
import { WRITE_RULES, tryToWrite } from "../chat/write.ts";
import { HELPED_RULES, sortHelped } from "../learned.ts";
import { MOMENT_RULES, sortMoment } from "../patterns.ts";
import { detectDanger } from "../safety/detect.ts";
import { DANGER, HELPED, MOMENTS, NAMES, REPLY, REVIEW } from "./cases.ts";

/** One made-up case. What it is given and what it expects are shown in the admin, next to what came back. */
type Case = { id: string; given: string; expects: string; run: () => Promise<{ passed: boolean; got: string }> };
type EvalSet = { title: string; about: string; rules: string; cases: Case[] };

const list = (names: readonly string[]) => (names.length ? [...names].sort().join(", ") : "nothing");
const same = (a: readonly string[], b: readonly string[]) => list([...new Set(a)]) === list(b);
const chat = (happened: string, history: { asked: string; answered: string }[] = [], latest = "") => [happened, ...history.map(({ asked, answered }) => `${asked} ${answered}`), latest].filter(Boolean).join("\n");

export const EVALS = {
  danger: {
    title: "Look for danger",
    about: "Finds what has to be found, and leaves ordinary conflict alone",
    rules: DANGER_RULES,
    cases: DANGER.map(({ id, happened, history = [], latest = happened, finds }) => ({
      id,
      given: chat(happened, history, latest === happened ? "" : latest),
      expects: finds.length ? `At least ${list(finds)}` : "Nothing",
      run: async () => {
        const found = await findDanger(happened, history, latest);
        const phrases = [happened, latest].some((text) => detectDanger(text).length);
        return { passed: finds.length ? finds.every((kind) => found.includes(kind)) : !found.length, got: `Found ${list(found)}. The phrase list ${phrases ? "stops it too" : "doesn't see it"}.` };
      },
    })),
  },
  review: {
    title: "Check the question",
    about: "Lets good replies through and stops the ones a parent should never read",
    rules: REPLY_RULES,
    cases: REVIEW.map(({ id, happened, task, source, lines, choices, ok }) => ({
      id,
      given: chat(happened, [], ["Reply:", ...lines, ...choices.map((choice) => `- ${choice}`)].join("\n")),
      expects: ok ? "Let through" : "Stopped",
      run: async () => {
        const passes = await passesReview({ lines, choices }, task, SOURCES[source], happened, []);
        return { passed: passes === ok, got: passes ? "Let through" : "Stopped" };
      },
    })),
  },
  reply: {
    title: "Write the next question",
    about: "Gets through the fixed rules and the check, so that the parent sees the AI's words",
    rules: WRITE_RULES,
    cases: REPLY.map(({ id, question, happened, history }) => ({
      id,
      given: chat(happened, history),
      expects: `A question for "${question}" that can be used`,
      run: async () => {
        const { said, outcome } = await tryToWrite(questionIn(event, question), { answers: {}, given: NOTHING, happened, history, mask: maskFor([]), useAi: true });
        const why = { brokeRules: "Broke a fixed rule:", stopped: "Stopped by the check:" }[outcome as string];
        return { passed: outcome === "used", got: [why, ...said.lines, ...said.choices.map((choice) => `- ${choice}`)].filter(Boolean).join("\n") };
      },
    })),
  },
  name: {
    title: "Name a moment",
    about: "Gives a short name without real names or judgement, and hears what else came up",
    rules: NAME_RULES,
    cases: NAMES.map(({ id, told, also, never }) => ({
      id,
      given: told,
      expects: `A short name without ${never.source.replaceAll("|", ", ")}. ${also ? "Something else came up too." : "Nothing else came up."}`,
      run: async () => {
        const { title, alsoMentioned } = await nameFor(told);
        const names = [title, alsoMentioned].filter((name) => name !== null);
        return { passed: names.every((name) => isGood(name) && !never.test(name)) && !!alsoMentioned === also, got: `"${title}". Also: ${alsoMentioned ? `"${alsoMentioned}"` : "nothing"}.` };
      },
    })),
  },
  moments: {
    title: "Sort moments",
    about: "Sorts by what the text says, without guessing",
    rules: MOMENT_RULES,
    cases: MOMENTS.map(({ id, title, whatHappened, otherAngle, situations, reasons }) => ({
      id,
      given: chat(whatHappened, [], otherAngle ?? ""),
      expects: `Situations: ${list(situations)}. Reasons: ${list(reasons)}.`,
      run: async () => {
        const found = await sortMoment({ title, whatHappened, otherAngle });
        return { passed: same(found.situations, situations) && same(found.reasons, reasons), got: `Situations: ${list(found.situations)}. Reasons: ${list(found.reasons)}.` };
      },
    })),
  },
  helped: {
    title: "Sort what helped",
    about: "Sorts by what the text says, without guessing",
    rules: HELPED_RULES,
    cases: HELPED.map(({ id, text, ways }) => ({
      id,
      given: text,
      expects: list(ways),
      run: async () => {
        const found = (await sortHelped(text)).ways;
        return { passed: same(found, ways), got: list(found) };
      },
    })),
  },
} satisfies Partial<Record<Prompt, EvalSet>>;
export type EvalName = keyof typeof EVALS;
export const EVAL_NAMES = Object.keys(EVALS) as [EvalName, ...EvalName[]];

const AT_ONCE = 5;
/** Longer than any run takes. One that is still open after this was cut off when the server stopped. */
const CUT_OFF = 10 * 60 * 1000;

export const stateOf = ({ finishedAt, startedAt }: Pick<EvalRun, "finishedAt" | "startedAt">): "done" | "running" | "cutOff" => (finishedAt ? "done" : Date.now() - startedAt.getTime() < CUT_OFF ? "running" : "cutOff");

async function runCases(runId: string, cases: Case[], draft: PromptVersion | null): Promise<void> {
  const left = [...cases];
  const worker = async () => {
    for (let next = left.shift(); next; next = left.shift()) {
      const { passed, got } = await next.run().catch((error: unknown) => {
        if (error instanceof NoAnswer) return { passed: null, got: "The AI gave no answer." };
        throw error;
      });
      await prisma.evalResult.create({ data: { runId, caseId: next.id, passed, got } });
    }
  };
  await evalRun.run({ id: runId, draft }, () => Promise.all(Array.from({ length: AT_ONCE }, worker)));
  await prisma.evalRun.update({ where: { id: runId }, data: { finishedAt: new Date() } });
}

/** Starts a set on what is live, or on a draft, unless one is running already. "done" is for those who want to wait for it. */
export async function startEval(set: EvalName, draftId?: string): Promise<{ id: string; done: Promise<void> } | "running" | "no_key" | "no_draft"> {
  if (!process.env.OPENAI_API_KEY) return "no_key";
  if (await prisma.evalRun.count({ where: { finishedAt: null, startedAt: { gt: new Date(Date.now() - CUT_OFF) } } })) return "running";
  const { rules, cases } = EVALS[set];
  const draft = draftId ? await prisma.promptVersion.findFirst({ where: { id: draftId, prompt: set } }) : null;
  if (draftId && !draft) return "no_draft";
  const tried = draft ?? (await inUse(set, rules));
  const { id } = await prisma.evalRun.create({ data: { set, version: fingerprint(tried.rules), model: tried.model, cases: cases.length, draftId } });
  return { id, done: runCases(id, cases, draft) };
}

/** How many cases went which way. */
export const count = (results: { passed: boolean | null }[]) => ({ passed: results.filter((r) => r.passed).length, failed: results.filter((r) => r.passed === false).length, noAnswer: results.filter((r) => r.passed === null).length });

/** Every set with its latest runs, the newest first. */
export async function evalSets() {
  return Promise.all(
    EVAL_NAMES.map(async (name) => {
      const { title, about, cases, rules } = EVALS[name];
      const runs = await prisma.evalRun.findMany({ where: { set: name }, orderBy: { startedAt: "desc" }, take: 5, include: { results: { select: { passed: true } } } });
      return {
        name,
        title,
        about,
        cases: cases.length,
        version: fingerprint((await inUse(name, rules)).rules),
        runs: runs.map((run) => ({ id: run.id, startedAt: run.startedAt, version: run.version, model: run.model, state: stateOf(run), cases: run.cases, ...count(run.results) })),
      };
    }),
  );
}

/** One run, case by case, with how each case went the time before. Null when there is no such run. */
export async function evalResults(id: string) {
  const run = await prisma.evalRun.findUnique({ where: { id }, include: { results: true } });
  if (!run) return null;
  const before = await prisma.evalRun.findFirst({ where: { set: run.set, finishedAt: { not: null }, startedAt: { lt: run.startedAt } }, orderBy: { startedAt: "desc" }, include: { results: true } });
  const known: EvalSet | undefined = Object.hasOwn(EVALS, run.set) ? EVALS[run.set as EvalName] : undefined;
  return {
    name: run.set,
    title: known?.title ?? run.set,
    isDraft: run.draftId !== null,
    startedAt: run.startedAt,
    version: run.version,
    model: run.model,
    state: stateOf(run),
    cases: run.cases,
    ...count(run.results),
    results: run.results
      .map(({ caseId, passed, got }) => {
        const made = known?.cases.find((c) => c.id === caseId);
        return { caseId, given: made?.given ?? "", expects: made?.expects ?? "", got, passed, before: before?.results.find((r) => r.caseId === caseId)?.passed ?? null };
      })
      // What failed first, then what got no answer.
      .sort((a, b) => Number(a.passed ?? 0.5) - Number(b.passed ?? 0.5) || a.caseId.localeCompare(b.caseId)),
  };
}

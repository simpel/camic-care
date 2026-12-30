import { type EvalRun, prisma } from "@camic/db";
import { z } from "zod";
import { MODELS, PROMPTS, fingerprint, inUse, isEditable } from "./ai/live.ts";
import { EVALS, EVAL_NAMES, type EvalName, count, stateOf } from "./evals/index.ts";

export const SaveDraft = z.object({ rules: z.string().trim().min(50).max(10_000), model: z.enum(MODELS), note: z.string().trim().min(1).max(200) });

export class PromptError extends Error {
  readonly code: "locked" | "not_found" | "not_passed";
  constructor(code: PromptError["code"]) {
    super(code);
    this.code = code;
  }
}

/** Every prompt, and whether what is live comes from the code or from the admin. */
export async function promptList() {
  const live = await prisma.livePrompt.findMany({ include: { version: true } });
  return Promise.all(
    EVAL_NAMES.map(async (name) => {
      const { rules, model } = await inUse(name, EVALS[name].rules);
      return { name, label: PROMPTS[name], editable: isEditable(name), version: fingerprint(rules), model, note: live.find((l) => l.prompt === name)?.version.note ?? null };
    }),
  );
}

/** Whether a run lets a draft go live: all the cases there are now, and every one passed. */
const allPassed = (name: EvalName, run: EvalRun & { results: { passed: boolean | null }[] }) => run.finishedAt !== null && run.results.filter((r) => r.passed).length === EVALS[name].cases.length;

/** One prompt with its text and history, the newest version first. */
export async function promptIn(name: EvalName) {
  const inCode = EVALS[name].rules;
  const [current, live, versions] = await Promise.all([
    inUse(name, inCode),
    prisma.livePrompt.findUnique({ where: { prompt: name }, include: { version: true } }),
    prisma.promptVersion.findMany({ where: { prompt: name }, orderBy: { createdAt: "desc" }, take: 30, include: { runs: { orderBy: { startedAt: "desc" }, take: 1, include: { results: { select: { passed: true } } } } } }),
  ]);
  return {
    name,
    label: PROMPTS[name],
    editable: isEditable(name),
    live: { id: live?.versionId ?? null, version: fingerprint(current.rules), rules: current.rules, model: current.model },
    code: { version: fingerprint(inCode), rules: inCode },
    /** The text in the code was changed after the live version was written, so that change isn't in use. */
    codeMovedOn: live !== null && live.version.codeVersion !== fingerprint(inCode),
    models: MODELS,
    versions: versions.map(({ id, rules, model, note, createdAt, publishedAt, runs: [run] }) => ({
      id,
      version: fingerprint(rules),
      rules,
      model,
      note,
      createdAt,
      publishedAt,
      run: run ? { id: run.id, state: stateOf(run), cases: run.cases, ...count(run.results) } : null,
      // What has been live before can be again, so that going back is never held up by an eval.
      canGoLive: id !== live?.versionId && (publishedAt !== null || (run !== undefined && allPassed(name, run))),
    })),
  };
}

export async function saveDraft(name: EvalName, draft: z.output<typeof SaveDraft>): Promise<{ id: string }> {
  if (!isEditable(name)) throw new PromptError("locked");
  // A form sends other line endings than the code has, and the fingerprint would see that as a change.
  const rules = draft.rules.replaceAll("\r\n", "\n");
  return prisma.promptVersion.create({ data: { ...draft, rules, prompt: name, codeVersion: fingerprint(EVALS[name].rules) }, select: { id: true } });
}

/** Puts a version live for everyone, or the text in the code when there is no version. */
export async function goLive(name: EvalName, versionId: string | null): Promise<void> {
  if (!isEditable(name)) throw new PromptError("locked");
  if (versionId === null) {
    await prisma.livePrompt.deleteMany({ where: { prompt: name } });
    return;
  }
  const version = await prisma.promptVersion.findFirst({
    where: { id: versionId, prompt: name },
    include: { runs: { orderBy: { startedAt: "desc" }, take: 1, include: { results: { select: { passed: true } } } } },
  });
  if (!version) throw new PromptError("not_found");
  const [run] = version.runs;
  if (!version.publishedAt && !(run && allPassed(name, run))) throw new PromptError("not_passed");
  await prisma.$transaction([
    prisma.livePrompt.upsert({ where: { prompt: name }, create: { prompt: name, versionId }, update: { versionId } }),
    prisma.promptVersion.update({ where: { id: versionId }, data: { publishedAt: new Date() } }),
  ]);
}

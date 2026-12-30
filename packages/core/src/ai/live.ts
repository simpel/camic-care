import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { type PromptVersion, prisma } from "@camic/db";

/** What a prompt can be run on. Add the price in use.ts together with a new one. */
export const MODELS = ["gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-sol"] as const;
const MODEL = MODELS[0];

/** What we ask AI for. Every call is counted under one of these, and the admin shows them with these words. */
export const PROMPTS = {
  danger: "Look for danger",
  reply: "Write the next question",
  review: "Check the question",
  name: "Name a moment",
  moments: "Sort moments",
  helped: "Sort what helped",
  picture: "Choose a drawing",
  draw: "Make a drawing",
  look: "Check a drawing",
} as const;
export type Prompt = keyof typeof PROMPTS;

/**
 * The prompts that can be changed in the admin. The look for danger and the check of each reply are what keeps the
 * others safe, so those two are only changed in the code, with a pull request. Never add them here.
 */
const EDITABLE: readonly Prompt[] = ["reply", "name", "moments", "helped"];
export const isEditable = (prompt: Prompt) => EDITABLE.includes(prompt);

/** The eval that is asking, if it is one, and the draft it tries. Its calls are counted apart from the parents'. */
export const evalRun = new AsyncLocalStorage<{ id: string; draft: PromptVersion | null }>();

/** Changes when the text does, so that numbers can be told apart before and after. */
export const fingerprint = (rules: string) => createHash("sha256").update(rules).digest("hex").slice(0, 8);

const isModel = (model: string) => MODELS.some((known) => known === model);

/** The text and model to use now: a draft that is being tried, what the admin has put live, or what is in the code. */
export async function inUse(prompt: Prompt, inCode: string): Promise<{ rules: string; model: string }> {
  const code = { rules: inCode, model: MODEL };
  if (!isEditable(prompt)) return code;
  const draft = evalRun.getStore()?.draft;
  if (draft?.prompt === prompt) return draft;
  // Read each time, so that going live or back works at once on every server. Any trouble means the text in the code.
  const live = await prisma.livePrompt.findUnique({ where: { prompt }, include: { version: true } }).catch((error: Error) => {
    console.error(`The live prompt couldn't be read: ${error.name}`);
    return null;
  });
  return live && isModel(live.version.model) ? live.version : code;
}

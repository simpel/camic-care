import type { Given } from "../given.ts";
import type { Answers, Question, Script } from "../script.ts";
import { event } from "./event.ts";
import { eventLong } from "./eventLong.ts";
import { goalFollowUp } from "./goalFollowUp.ts";
import { lookBack } from "./lookBack.ts";
import { momentFollowUp } from "./momentFollowUp.ts";
import { newGoal } from "./newGoal.ts";
import { talk } from "./talk.ts";

export const SCRIPTS = { talk, event, eventLong, momentFollowUp, newGoal, goalFollowUp, lookBack } as const satisfies Record<string, Script>;
export type ScriptName = keyof typeof SCRIPTS;

export function scriptOf(chat: { script: string }): Script {
  if (!Object.hasOwn(SCRIPTS, chat.script)) throw new Error("A saved chat has a script the app no longer knows.");
  return SCRIPTS[chat.script as ScriptName];
}

export function questionIn(script: Script, key: string): Question {
  const question = Object.hasOwn(script.questions, key) ? script.questions[key] : undefined;
  if (!question) throw new Error("A saved chat has a question the app no longer knows.");
  return question;
}

/** The next question to ask after this one, or the first. Leaves out what doesn't apply. */
export function keyAfter(script: Script, key: string | null, answers: Answers, given: Given): string {
  const keys = Object.keys(script.questions);
  const next = keys.slice(key === null ? 0 : keys.indexOf(key) + 1).find((k) => !questionIn(script, k).skip?.(answers, given));
  if (!next) throw new Error("An open chat had no next question.");
  return next;
}

/** The goodbye, which nobody answers. */
export const isLast = (script: Script, key: string): boolean => Object.keys(script.questions).at(-1) === key;

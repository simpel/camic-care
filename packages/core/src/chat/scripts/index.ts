import type { Question, Script } from "../script.ts";
import { event } from "./event.ts";
import { goalFollowUp } from "./goalFollowUp.ts";
import { momentFollowUp } from "./momentFollowUp.ts";

export const SCRIPTS = { event, momentFollowUp, goalFollowUp } as const satisfies Record<string, Script>;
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

export const keyAfter = (script: Script, key: string): string | undefined => {
  const keys = Object.keys(script.questions);
  return keys[keys.indexOf(key) + 1];
};

import type { Chat, Goal, Moment, Prisma, Teen } from "@camic/db";
import type { Source } from "./sources.ts";

/** What the parent has answered so far, by question. */
export type Answers = Record<string, string | undefined>;

export type Said = { lines: string[]; choices: string[] };

/** A chat with what it is about, which decides the words of a follow-up. */
export type About = Chat & { moment: Moment | null; goal: Goal | null; teens: Teen[] };

export type Question = {
  /** Index in the script's steps. */
  step: number;
  source: Source["id"] | null;
  /** What the AI is asked to do. Without it, the fixed text is always used. */
  task: string | null;
  /** Shown when there is no AI, or when its words didn't pass the checks. The whole chat works on these alone. */
  fixed: (answers: Answers) => Said;
  /** Choices that are always there, after any the AI wrote. */
  always?: string[];
  /** Shows what they have got to so far, before the question. */
  showsSoFar?: true;
  /** What an answer changes outside the chat. Runs once, together with saving the answer. */
  save?: (tx: Prisma.TransactionClient, about: About, answers: Answers) => Promise<void>;
};

/** One kind of chat: what it asks and in which order. The engine in tools/chats.ts runs any of them. */
export type Script = {
  /** Change this when a question, its order or a fixed text changes: it is saved with each chat. */
  version: string;
  steps: readonly string[];
  /** In the order they are asked. The last one is a goodbye, with nothing to answer. */
  questions: Readonly<Record<string, Question>>;
  /** What the chat has led to, for the summary. */
  soFar: (answers: Answers) => { label: string; text: string | undefined }[];
  /** What the AI is told that the chat is about. */
  background: (about: About) => string;
};

export const say = (lines: string[], choices: string[] = []): Said => ({ lines, choices });

import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { type OpenAILanguageModelResponsesOptions, createOpenAI } from "@ai-sdk/openai";
import { type AiOutcome, prisma } from "@camic/db";
import { type LanguageModelUsage, NoObjectGeneratedError, Output, generateText } from "ai";
import type { z } from "zod";

export const MODEL = "gpt-6-luna";

/** What we ask AI for. Every call is counted under one of these, and the admin shows them with these words. */
export const PROMPTS = {
  danger: "Look for danger",
  reply: "Write the next question",
  review: "Check the question",
  name: "Name a moment",
  moments: "Sort moments",
  helped: "Sort what helped",
} as const;
export type Prompt = keyof typeof PROMPTS;

/** The eval that is asking, if it is one. Its calls are counted apart from the parents'. */
export const evalRun = new AsyncLocalStorage<string>();

/** Changes when the text does, so that numbers can be told apart before and after. */
export const fingerprint = (rules: string) => createHash("sha256").update(rules).digest("hex").slice(0, 8);

/** Thrown when there is no answer to use: no key, too slow, or not in the shape we asked for. */
export class NoAnswer extends Error {}

/**
 * The only place that talks to an AI model. The rules come first and separately, and what people wrote is passed on
 * as data in JSON, so a sentence that looks like an instruction stays a sentence.
 */
export async function ask<S extends z.ZodType>(question: { prompt: Prompt; rules: string; data: object; schema: S; timeout: number }): Promise<z.output<S>> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new NoAnswer("no key");
  const started = Date.now();
  const count = (outcome: AiOutcome, usage?: LanguageModelUsage) =>
    prisma.aiCall
      .create({
        data: {
          prompt: question.prompt,
          version: fingerprint(question.rules),
          model: MODEL,
          outcome,
          evalRunId: evalRun.getStore(),
          ms: Date.now() - started,
          inputTokens: usage?.inputTokens,
          cachedTokens: usage?.inputTokenDetails.cacheReadTokens,
          outputTokens: usage?.outputTokens,
        },
        select: { id: true },
      })
      // Counting must never get in the way of an answer.
      .catch((error: Error) => void console.error(`An AI call wasn't counted: ${error.name}`));
  try {
    const { output, usage } = await generateText({
      model: createOpenAI({ apiKey, baseURL: "https://api.openai.com/v1" })(MODEL),
      system: question.rules,
      prompt: withoutContactDetails(JSON.stringify(question.data)),
      output: Output.object({ schema: question.schema }),
      maxOutputTokens: 1500,
      maxRetries: 0,
      timeout: question.timeout,
      providerOptions: { openai: { store: false, reasoningEffort: "low", textVerbosity: "low" } satisfies OpenAILanguageModelResponsesOptions },
    });
    const answer = question.schema.parse(output);
    const counted = count("used", usage);
    if (answer && typeof answer === "object") calls.set(answer, counted);
    return answer;
  } catch (error) {
    // The type only: the message can quote what the person wrote.
    const name = error instanceof Error ? error.name : "unknown";
    void count(name === "TimeoutError" || name === "AbortError" ? "tooSlow" : "failed", NoObjectGeneratedError.isInstance(error) ? error.usage : undefined);
    console.error(`AI gave no answer: ${name}`);
    throw new NoAnswer(name);
  }
}

const calls = new WeakMap<object, Promise<{ id: string } | void>>();

/** Says that an answer from `ask` wasn't used after all, so that the numbers in the admin show it. */
export async function notUsed(answer: object, outcome: "brokeRules" | "stopped"): Promise<void> {
  const call = await calls.get(answer);
  if (call) await prisma.aiCall.update({ where: { id: call.id }, data: { outcome } }).catch((error: Error) => console.error(`An AI call wasn't counted: ${error.name}`));
}

/** Removes what points straight to a person. Names in running text can't be found reliably, so the app asks for none. */
export const withoutContactDetails = (text: string) =>
  text
    .replace(/[\p{L}\d._%+-]+@[\p{L}\d.-]+\.\p{L}{2,}/gu, "[email]")
    .replace(/\bhttps?:\/\/[^\s"\\]+/gi, "[link]")
    .replace(/(?<![\w@])@[\w.]{3,}/g, "[account]")
    // Not dates such as 2026-12-29: a phone number has at least nine digits.
    .replace(/\+?\d(?:[\s().-]*\d){8,}/g, "[phone]")
    .replace(/\b\d{6}(?:\d{2})?[-+]\d{4}\b/g, "[id number]");

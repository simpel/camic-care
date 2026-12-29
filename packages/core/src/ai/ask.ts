import { type OpenAILanguageModelResponsesOptions, createOpenAI } from "@ai-sdk/openai";
import { Output, generateText } from "ai";
import type { z } from "zod";

const MODEL = "gpt-6-luna";

/** Thrown when there is no answer to use: no key, too slow, or not in the shape we asked for. */
export class NoAnswer extends Error {}

/**
 * The only place that talks to an AI model. The rules come first and separately, and what people wrote is passed on
 * as data in JSON, so a sentence that looks like an instruction stays a sentence.
 */
export async function ask<S extends z.ZodType>(question: { rules: string; data: object; schema: S; timeout: number }): Promise<z.output<S>> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new NoAnswer("no key");
  try {
    const { output } = await generateText({
      model: createOpenAI({ apiKey, baseURL: "https://api.openai.com/v1" })(MODEL),
      system: question.rules,
      prompt: withoutContactDetails(JSON.stringify(question.data)),
      output: Output.object({ schema: question.schema }),
      maxOutputTokens: 1500,
      maxRetries: 0,
      timeout: question.timeout,
      providerOptions: { openai: { store: false, reasoningEffort: "low", textVerbosity: "low" } satisfies OpenAILanguageModelResponsesOptions },
    });
    return question.schema.parse(output);
  } catch (error) {
    // The type only: the message can quote what the person wrote.
    const name = error instanceof Error ? error.name : "unknown";
    console.error(`AI gave no answer: ${name}`);
    throw new NoAnswer(name);
  }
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

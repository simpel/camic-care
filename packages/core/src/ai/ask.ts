import { type OpenAIImageModelEditOptions, type OpenAILanguageModelResponsesOptions, createOpenAI } from "@ai-sdk/openai";
import { type AiOutcome, prisma } from "@camic/db";
import { NoObjectGeneratedError, Output, generateImage, generateText } from "ai";
import type { z } from "zod";
import { type Prompt, evalRun, fingerprint, inUse } from "./live.ts";

const IMAGE_MODEL = "gpt-image-2.6-flare";

/** Thrown when there is no answer to use: no key, too slow, or not in the shape we asked for. */
export class NoAnswer extends Error {}

/**
 * This file is the only place that talks to an AI model. "rules" is the text in the code, which the admin may have
 * replaced (live.ts). The rules come first and separately, and what people wrote is passed on as data in JSON, so a
 * sentence that looks like an instruction stays a sentence.
 */
export async function ask<S extends z.ZodType>(question: { prompt: Prompt; rules: string; data: object; image?: Uint8Array; schema: S; timeout: number }): Promise<z.output<S>> {
  const { rules, model } = await inUse(question.prompt, question.rules);
  return counted({ prompt: question.prompt, version: fingerprint(rules), model }, async (openai) => {
    const { output, usage } = await generateText({
      model: openai(model),
      system: rules,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: withoutContactDetails(JSON.stringify(question.data)) },
            ...(question.image ? [{ type: "file" as const, data: question.image, mediaType: "image/webp" }] : []),
          ],
        },
      ],
      output: Output.object({ schema: question.schema }),
      maxOutputTokens: 1500,
      maxRetries: 0,
      timeout: question.timeout,
      providerOptions: { openai: { store: false, reasoningEffort: "low", textVerbosity: "low" } satisfies OpenAILanguageModelResponsesOptions },
    });
    return { answer: question.schema.parse(output), usage };
  });
}

/**
 * Draws something new in the style of the pictures in "like", as WebP. "style" is the part of the prompt that is the
 * same each time. It can take two minutes, so never let anyone wait for it.
 */
export async function draw(picture: { what: string; style: string; like: Uint8Array[]; size: `${number}x${number}`; background: "transparent" | "opaque" }): Promise<Uint8Array<ArrayBuffer>> {
  return counted({ prompt: "draw", version: fingerprint(picture.style), model: IMAGE_MODEL }, async (openai) => {
    const { image, usage } = await generateImage({
      model: openai.image(IMAGE_MODEL),
      prompt: { text: `${picture.what}\n${picture.style}`, images: picture.like },
      size: picture.size,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(120_000),
      providerOptions: { openai: { background: picture.background, quality: "medium", outputFormat: "webp", outputCompression: 80, moderation: "auto" } satisfies OpenAIImageModelEditOptions },
    });
    return { answer: new Uint8Array(image.uint8Array), usage };
  });
}

type Usage = { inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number } };

/** Makes one call and saves what it was, how it ended and its tokens. Never what was sent or answered. */
async function counted<T>(call: { prompt: Prompt; version: string; model: string }, use: (openai: ReturnType<typeof createOpenAI>) => Promise<{ answer: T; usage: Usage }>): Promise<T> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new NoAnswer("no key");
  const started = Date.now();
  const count = (outcome: AiOutcome, usage?: Usage) =>
    prisma.aiCall
      .create({
        data: {
          ...call,
          outcome,
          evalRunId: evalRun.getStore()?.id,
          ms: Date.now() - started,
          inputTokens: usage?.inputTokens,
          cachedTokens: usage?.inputTokenDetails?.cacheReadTokens,
          outputTokens: usage?.outputTokens,
        },
        select: { id: true },
      })
      // Counting must never get in the way of an answer.
      .catch((error: Error) => void console.error(`An AI call wasn't counted: ${error.name}`));
  try {
    const { answer, usage } = await use(createOpenAI({ apiKey, baseURL: "https://api.openai.com/v1" }));
    const saved = count("used", usage);
    if (answer && typeof answer === "object") calls.set(answer, saved);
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

/** Says that an answer from `ask` or `draw` wasn't used after all, so that the numbers in the admin show it. */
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

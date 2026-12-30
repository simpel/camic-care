import { type OpenAIImageModelEditOptions, type OpenAILanguageModelResponsesOptions, createOpenAI } from "@ai-sdk/openai";
import { Output, generateImage, generateText } from "ai";
import type { z } from "zod";

const MODEL = "gpt-6-luna";
const IMAGE_MODEL = "gpt-image-2.6-flare";

/** Thrown when there is no answer to use: no key, too slow, or not in the shape we asked for. */
export class NoAnswer extends Error {}

/**
 * This file is the only place that talks to an AI model. The rules come first and separately, and what people wrote is passed on
 * as data in JSON, so a sentence that looks like an instruction stays a sentence.
 */
export async function ask<S extends z.ZodType>(question: { rules: string; data: object; image?: Uint8Array; schema: S; timeout: number }): Promise<z.output<S>> {
  return answered(async (openai) => {
    const { output } = await generateText({
      model: openai(MODEL),
      system: question.rules,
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
    return question.schema.parse(output);
  });
}

/** Draws something new in the style of the pictures in "like", as WebP. It can take two minutes, so never let anyone wait for it. */
export async function draw(picture: { prompt: string; like: Uint8Array[]; size: `${number}x${number}`; background: "transparent" | "opaque" }): Promise<Uint8Array<ArrayBuffer>> {
  return answered(async (openai) => {
    const { image } = await generateImage({
      model: openai.image(IMAGE_MODEL),
      prompt: { text: picture.prompt, images: picture.like },
      size: picture.size,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(120_000),
      providerOptions: { openai: { background: picture.background, quality: "medium", outputFormat: "webp", outputCompression: 80, moderation: "auto" } satisfies OpenAIImageModelEditOptions },
    });
    return new Uint8Array(image.uint8Array);
  });
}

async function answered<T>(use: (openai: ReturnType<typeof createOpenAI>) => Promise<T>): Promise<T> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new NoAnswer("no key");
  try {
    return await use(createOpenAI({ apiKey, baseURL: "https://api.openai.com/v1" }));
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

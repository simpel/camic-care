import {
  generateObject,
  generateText,
  streamText,
  type GenerateTextOnEndCallback,
  type LanguageModelUsage,
  type ModelMessage,
  type StopCondition,
  type ToolSet,
} from "ai";
import type { z } from "zod";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { assertLlmAllowed, reportUsageToStripe } from "@repo/billing";
import { MAX_OUTPUT_TOKENS, getModel, getProviderOptions, type Feature } from "./models";

/**
 * The only sanctioned model-call path in the repo. Every feature that talks
 * to an LLM must go through `runGenerateText` / `runGenerateObject` /
 * `runStreamText` below — never call the AI SDK's `generateText` /
 * `generateObject` / `streamText` directly elsewhere, since that would skip
 * the entitlement check and usage metering done here.
 */

/**
 * Lets a caller hand off a background task to run after the response has
 * been sent (e.g. Next.js's `after()`), instead of blocking on it or letting
 * it float as an unhandled fire-and-forget promise.
 */
export type Defer = (task: () => Promise<void>) => void;

export type RunOpts = {
  userId: string;
  feature: Feature;
  system?: string;
  defer?: Defer;
};

/**
 * Creates the LlmUsage row for a completed call and kicks off Stripe meter
 * reporting for it. Never throws: a failure to record usage or to report it
 * to Stripe must not fail the user-facing LLM call, so every failure is
 * caught and logged instead.
 */
async function recordUsage(args: {
  userId: string;
  feature: Feature;
  model: string;
  usage: LanguageModelUsage | undefined;
  defer?: Defer;
}): Promise<void> {
  try {
    const inputTokens = args.usage?.inputTokens ?? 0;
    const outputTokens = args.usage?.outputTokens ?? 0;
    const totalTokens = args.usage?.totalTokens ?? inputTokens + outputTokens;
    const profileId = await resolveProfileId(args.userId);

    const row = await prisma.llmUsage.create({
      data: {
        profileId,
        feature: args.feature,
        model: args.model,
        inputTokens,
        outputTokens,
        totalTokens,
      },
    });

    // Both paths must end up awaiting the Stripe call.
    //
    // The `defer` path hands the task to the runtime (Next.js `after()`),
    // which keeps the instance alive until it settles. The inline path has no
    // such help: leaving the promise unawaited meant the meter event was
    // merely *started* before the caller returned, and on serverless the
    // instance can be frozen before it completes — silently dropping usage.
    // The reports cron is the caller that hits this path.
    const report = async (): Promise<void> => {
      try {
        await reportUsageToStripe(row.id);
      } catch (err) {
        console.error(`Failed to report usage row ${row.id} to Stripe`, err);
      }
    };

    if (args.defer) {
      args.defer(report);
    } else {
      await report();
    }
  } catch (err) {
    console.error("Failed to record LLM usage", err);
  }
}

export async function runGenerateText(
  opts: RunOpts & { prompt: string },
): Promise<string> {
  await assertLlmAllowed(opts.userId);

  const model = getModel(opts.feature);
  const result = await generateText({
    model,
    system: opts.system,
    prompt: opts.prompt,
    maxOutputTokens: MAX_OUTPUT_TOKENS[opts.feature],
    providerOptions: getProviderOptions(opts.feature),
  });

  await recordUsage({
    userId: opts.userId,
    feature: opts.feature,
    model,
    usage: result.usage,
    defer: opts.defer,
  });

  return result.text;
}

export async function runGenerateObject<T>(
  opts: RunOpts & { schema: z.ZodType<T>; prompt: string },
): Promise<T> {
  await assertLlmAllowed(opts.userId);

  const model = getModel(opts.feature);
  const result = await generateObject({
    model,
    system: opts.system,
    prompt: opts.prompt,
    schema: opts.schema,
    maxOutputTokens: MAX_OUTPUT_TOKENS[opts.feature],
    providerOptions: getProviderOptions(opts.feature),
  });

  await recordUsage({
    userId: opts.userId,
    feature: opts.feature,
    model,
    usage: result.usage,
    defer: opts.defer,
  });

  return result.object;
}

export type RunStreamTextOpts<TOOLS extends ToolSet = ToolSet> = RunOpts & {
  messages: ModelMessage[];
  tools?: TOOLS;
  stopWhen?: StopCondition<TOOLS> | StopCondition<TOOLS>[];
  onFinish?: GenerateTextOnEndCallback<TOOLS>;
};

/**
 * `streamText` itself is synchronous (it returns immediately and streams as
 * data arrives), but the entitlement check is async and must complete
 * *before* any tokens are requested from the model — otherwise a
 * disallowed caller could already be mid-stream by the time the check
 * rejects. So this wrapper is `async` and resolves to the stream result only
 * after `assertLlmAllowed` has passed.
 *
 * Usage accounting for streamed calls (including multi-step tool loops) is
 * captured from `onFinish`'s aggregated `usage` field, which sums usage
 * across every step — the AI SDK v7 successor to the v5-era `totalUsage`
 * field (still present here as a deprecated alias with the same value). Any
 * caller-supplied `onFinish` is invoked first, then usage is recorded, so a
 * caller can inspect the stream result before metering runs.
 */
export async function runStreamText<TOOLS extends ToolSet = ToolSet>(
  opts: RunStreamTextOpts<TOOLS>,
): Promise<ReturnType<typeof streamText<TOOLS>>> {
  await assertLlmAllowed(opts.userId);

  const model = getModel(opts.feature);

  return streamText<TOOLS>({
    model,
    system: opts.system,
    messages: opts.messages,
    tools: opts.tools,
    stopWhen: opts.stopWhen,
    maxOutputTokens: MAX_OUTPUT_TOKENS[opts.feature],
    providerOptions: getProviderOptions(opts.feature),
    onFinish: async (event) => {
      await opts.onFinish?.(event);
      await recordUsage({
        userId: opts.userId,
        feature: opts.feature,
        model,
        usage: event.usage,
        defer: opts.defer,
      });
    },
  });
}

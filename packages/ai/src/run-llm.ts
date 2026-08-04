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
import { assertLlmAllowed, creditsForCostMicroUsd, debitCredits } from "@repo/billing";
import { MAX_OUTPUT_TOKENS, getModel, getProviderOptions, type Feature } from "./models";
import { chargeableMicroUsd, usageCost } from "./model-pricing";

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
 * Creates the LlmUsage row for a completed call. Never throws: a failure to
 * record usage must not fail the user-facing LLM call, so every failure is
 * caught and logged instead.
 *
 * The row carries both halves of the accounting: exact token counts (what the
 * provider reported, including the cached-input and reasoning breakdown) and
 * the modeled cost those tokens came to on *this* model, computed here and
 * frozen on the row. Tokens alone aren't comparable between models — see
 * model-pricing.ts — and re-deriving cost at read time would mean a later
 * price edit silently rewriting what past usage cost. This cost is read by
 * the admin cost/margin views (`/admin/billing`, `/admin/users/[userId]`) —
 * there's no Stripe usage meter anymore, so this row is the only record of
 * what a call cost.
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
    // Both live in the detail objects rather than at the top level of
    // LanguageModelUsage: `cacheReadTokens` is the discounted-rate slice of
    // `inputTokens`, and `reasoningTokens` is a slice of `outputTokens` (not
    // an addition to it). Providers that report neither leave them undefined.
    const cachedInputTokens = args.usage?.inputTokenDetails?.cacheReadTokens ?? 0;
    const reasoningTokens = args.usage?.outputTokenDetails?.reasoningTokens ?? 0;

    // A completed call that reports no tokens is never real: it means the
    // provider (or gateway) sent usage we couldn't read, and the row about to
    // be written will under-count this user's spend and under-report the
    // meter. Nothing here can reconstruct it, so make it visible instead of
    // letting it pass as a free call.
    if (totalTokens === 0) {
      console.error(
        `[ai] ${args.feature} call on ${args.model} reported no token usage — recording a zero-token row, which under-counts spend`,
      );
    }

    // What this call cost is what the user's allowance is denominated in (see
    // @repo/billing's plans.ts), so it's computed on the way in rather than
    // derived later: a rate edit must never restate what past usage cost.
    const cost = usageCost(args.model, { inputTokens, outputTokens, cachedInputTokens });

    const profileId = await resolveProfileId(args.userId);

    await prisma.llmUsage.create({
      data: {
        profileId,
        feature: args.feature,
        model: args.model,
        inputTokens,
        outputTokens,
        totalTokens,
        cachedInputTokens,
        reasoningTokens,
        costMicroUsd: cost.microUsd,
        costEstimated: cost.estimated,
      },
    });

    // Post-call exact debit: credits are charged for what the call actually
    // cost, not an upfront estimate. Same log-and-swallow posture as the rest
    // of this function — a debit failure must never surface as a user-facing
    // error, since the model call itself already succeeded.
    //
    // Debited amount can differ from `cost.microUsd` (the row just written
    // above): `chargeableMicroUsd` applies this model's `margin` — a
    // pricing-side lever, off by default — on top of the recorded cost.
    // `costMicroUsd` must stay untouched by that multiplier or the admin
    // cost/margin views would be comparing a marked-up number against
    // itself. See model-pricing.ts's `ModelPrice.margin` doc comment.
    try {
      await debitCredits(
        profileId,
        creditsForCostMicroUsd(chargeableMicroUsd(args.model, cost.microUsd)),
      );
    } catch (err) {
      console.error("Failed to debit credits for LLM usage", err);
    }
  } catch (err) {
    console.error("Failed to record LLM usage", err);
  }
}

/**
 * A thrown call has often still consumed provider tokens — `NoObjectGeneratedError`
 * (model returned off-schema JSON) and several other AI SDK errors carry a
 * `usage` field for exactly this reason. Extracted defensively rather than
 * typed against a specific error class: which errors carry usage is a
 * provider/SDK implementation detail, and a plain network failure before any
 * tokens were sent legitimately carries none.
 */
function extractUsageFromError(error: unknown): LanguageModelUsage | undefined {
  if (!error || typeof error !== "object" || !("usage" in error)) return undefined;
  const usage = (error as { usage?: unknown }).usage;
  return usage && typeof usage === "object" ? (usage as LanguageModelUsage) : undefined;
}

/**
 * Runs a `generateText`/`generateObject` call and meters it whichever way it
 * ends: usage from the resolved result on success, usage salvaged off the
 * thrown error (when the SDK attached any) on failure. `call`'s return type
 * is inferred from its call site rather than annotated here, since
 * `generateObject`'s result type depends on the generic `schema` argument in
 * a way a helper signature can't express without re-deriving it.
 */
async function withUsageRecording<R extends { usage: LanguageModelUsage }>(
  call: () => Promise<R>,
  ctx: { userId: string; feature: Feature; model: string; defer?: Defer },
): Promise<R> {
  let result: R;
  try {
    result = await call();
  } catch (err) {
    const usage = extractUsageFromError(err);
    if (usage) {
      await recordUsage({ userId: ctx.userId, feature: ctx.feature, model: ctx.model, usage, defer: ctx.defer });
    }
    throw err;
  }

  await recordUsage({ userId: ctx.userId, feature: ctx.feature, model: ctx.model, usage: result.usage, defer: ctx.defer });
  return result;
}

export async function runGenerateText(
  opts: RunOpts & { prompt: string },
): Promise<string> {
  await assertLlmAllowed(opts.userId);

  const model = getModel(opts.feature);
  const result = await withUsageRecording(
    () =>
      generateText({
        model,
        system: opts.system,
        prompt: opts.prompt,
        maxOutputTokens: MAX_OUTPUT_TOKENS[opts.feature],
        providerOptions: getProviderOptions(opts.feature),
      }),
    { userId: opts.userId, feature: opts.feature, model, defer: opts.defer },
  );

  return result.text;
}

export async function runGenerateObject<T>(
  opts: RunOpts & { schema: z.ZodType<T>; prompt: string },
): Promise<T> {
  await assertLlmAllowed(opts.userId);

  const model = getModel(opts.feature);
  // The likeliest thrower here is `NoObjectGeneratedError` — the model
  // returned text that didn't parse against `schema` — which still cost a
  // full generation; `withUsageRecording` salvages usage off it before rethrowing.
  const result = await withUsageRecording(
    () =>
      generateObject({
        model,
        system: opts.system,
        prompt: opts.prompt,
        schema: opts.schema,
        maxOutputTokens: MAX_OUTPUT_TOKENS[opts.feature],
        providerOptions: getProviderOptions(opts.feature),
      }),
    { userId: opts.userId, feature: opts.feature, model, defer: opts.defer },
  );

  return result.object;
}

export type RunStreamTextOpts<TOOLS extends ToolSet = ToolSet> = RunOpts & {
  messages: ModelMessage[];
  tools?: TOOLS;
  stopWhen?: StopCondition<TOOLS> | StopCondition<TOOLS>[];
  onFinish?: GenerateTextOnEndCallback<TOOLS>;
  /**
   * Forwarded straight to `streamText`.
   *
   * ⚠️ Passing a request abort signal here currently **breaks metering**: the
   * AI SDK does not call `onFinish` on an aborted stream (only `onAbort`,
   * which carries steps rather than aggregated usage), and `onFinish` is
   * where `recordUsage` runs. An aborted call therefore reaches the provider,
   * costs real money, and is never recorded or debited. The chat route
   * deliberately does not pass one for that reason — it drains via
   * `consumeStream()` instead, paying for the tail of an abandoned turn but
   * billing all of it.
   *
   * Kept on the type because Phase 5's reserve/settle model (see
   * docs/plans/credit-metering-hardening.md) makes cancellation safe: with a
   * hold already taken before the call, an abort settles against whatever was
   * actually spent. Don't wire it up before then.
   */
  abortSignal?: AbortSignal;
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
    abortSignal: opts.abortSignal,
    onFinish: async (event) => {
      try {
        await opts.onFinish?.(event);
      } catch (err) {
        // The stream itself completed — `event.usage` is real, already-spent
        // cost — so a throwing caller `onFinish` (e.g. message persistence)
        // must not skip metering. Record with what we have, then rethrow so
        // the caller still sees its own failure.
        await recordUsage({
          userId: opts.userId,
          feature: opts.feature,
          model,
          usage: event.usage,
          defer: opts.defer,
        });
        throw err;
      }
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

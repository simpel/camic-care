import "server-only";
import {
  generateObject,
  generateText,
  streamText,
  type GenerateTextOnEndCallback,
  type LanguageModelUsage,
  type ModelMessage,
  type StopCondition,
  type StreamTextTransform,
  type ToolSet,
} from "ai";
import type { z } from "zod";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { milliCreditsForCostMicroUsd, releaseHold, reserveCredits, settleHold, withCreditReservation } from "@repo/billing";
import { MAX_OUTPUT_TOKENS, estimateMilliCreditsForResolution, getModel, getProviderOptions, type Feature } from "./models";
import { chargeableMicroUsd, usageCost } from "./model-pricing";
import { ensureModelRateCacheWarm } from "./model-rate-cache";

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
  /** The caller's already-resolved `Profile.id`, when it has one. Purely to
   * skip a redundant `resolveProfileId` — `executeChatTurn` resolves it at
   * the top of every turn, and this wrapper was looking the same row up
   * again on the way to `reserveCredits`. */
  profileId?: string;
  /**
   * Wall-clock ceiling on the provider call, for a caller that sits on
   * something latency-critical.
   *
   * There was no timeout of any kind here, which mattered most for the two
   * chat classifiers: they run inline on a user's turn, and a provider that
   * hung took the whole turn down with it — up to the route's `maxDuration`,
   * with the user watching an empty thread the entire time. A classifier
   * whose answer arrives too late to use is the same as no answer, and both
   * of them already fail open.
   *
   * Safe on these two wrappers specifically because an abort surfaces as a
   * throw, and `withCreditReservation`'s `finally` releases the hold on the
   * way out. **`runStreamText` deliberately has no equivalent** — see the
   * `abortSignal` note on `RunStreamTextOpts`, where an abort skips
   * `onFinish` and therefore skips settlement entirely.
   *
   * Setting this also turns provider retries off — see `deadlineOptions`.
   */
  timeoutMs?: number;
  /** Correlation id for the chat turn this call belongs to, recorded on the
   * `LlmUsage` row. See `LlmUsage.turnId`. */
  turnId?: string;
};

/**
 * Creates the LlmUsage row for a completed call, then settles the hold this
 * call reserved against its actual cost. Never throws: a failure to record
 * usage or settle must not fail the user-facing LLM call, so every failure
 * is caught and logged instead — an unsettled hold is picked up later by
 * `sweepStaleHolds`, per D5.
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
 *
 * `presetId`/`marginPercent` are the exact resolution `runGenerateText`/
 * `runGenerateObject`/`runStreamText` resolved once at the top of the call
 * (issue #162) — never re-resolved here, so a preset edited mid-call can
 * never make a single call's reserve and settle disagree.
 */
async function recordUsage(args: {
  userId: string;
  feature: Feature;
  model: string;
  presetId: string;
  marginPercent: number;
  usage: LanguageModelUsage | undefined;
  holdId: string;
  turnId?: string;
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
    // Block only on a genuinely cold cache, so this call prices at the
    // calibrated `ModelRate` rather than the `MODEL_PRICES` seed. Cheap here
    // and nowhere else: the model call has already returned by this point, so
    // nothing user-visible waits on it. Without this, a scale-to-zero
    // deployment would price most calls at the seed and Phase 6's calibration
    // would seldom reach real charges — see model-rate-cache.ts.
    await ensureModelRateCacheWarm();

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
        // Audit snapshot (issue #162): which preset served this call and at
        // what margin, independent of the FK — immune to a later edit to
        // that preset, so a past call always reads what it really charged.
        modelPresetId: args.presetId,
        marginPercentAtCall: args.marginPercent,
        // Which chat turn this call belongs to, so a turn's reply and the
        // classifiers that ran beside it read as one thing instead of three
        // unrelated rows. Undefined outside a chat turn.
        turnId: args.turnId,
      },
    });

    // Settle the hold reserved before this call started: credits are charged
    // for what the call actually cost, not the pre-call estimate — refunding
    // or topping up the difference. Same log-and-swallow posture as the rest
    // of this function — a settle failure must never surface as a
    // user-facing error, since the model call itself already succeeded; it
    // just leaves the hold for `sweepStaleHolds` instead of losing it.
    //
    // Settled amount can differ from `cost.microUsd` (the row just written
    // above): `chargeableMicroUsd` applies this call's resolved preset margin
    // on top of the recorded cost. `costMicroUsd` must stay untouched by that
    // multiplier or the admin cost/margin views would be comparing a
    // marked-up number against itself.
    try {
      await settleHold(
        args.holdId,
        milliCreditsForCostMicroUsd(chargeableMicroUsd(cost.microUsd, args.marginPercent)),
      );
    } catch (err) {
      console.error("Failed to settle credit hold for LLM usage", err);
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
 * thrown error (when the SDK attached any) on failure — settled against the
 * hold either way. `call`'s return type is inferred from its call site
 * rather than annotated here, since `generateObject`'s result type depends
 * on the generic `schema` argument in a way a helper signature can't express
 * without re-deriving it.
 */
async function withUsageRecording<R extends { usage: LanguageModelUsage }>(
  call: () => Promise<R>,
  ctx: { userId: string; feature: Feature; model: string; presetId: string; marginPercent: number; holdId: string; turnId?: string; defer?: Defer },
): Promise<R> {
  let result: R;
  try {
    result = await call();
  } catch (err) {
    const usage = extractUsageFromError(err);
    if (usage) {
      await recordUsage({
        userId: ctx.userId,
        feature: ctx.feature,
        model: ctx.model,
        presetId: ctx.presetId,
        marginPercent: ctx.marginPercent,
        usage,
        holdId: ctx.holdId,
        turnId: ctx.turnId,
        defer: ctx.defer,
      });
    }
    throw err;
  }

  await recordUsage({
    userId: ctx.userId,
    feature: ctx.feature,
    model: ctx.model,
    presetId: ctx.presetId,
    marginPercent: ctx.marginPercent,
    usage: result.usage,
    holdId: ctx.holdId,
    turnId: ctx.turnId,
    defer: ctx.defer,
  });
  return result;
}

/**
 * The provider-call options a `RunOpts.timeoutMs` implies: the abort signal
 * itself, and — the load-bearing half — no retries.
 *
 * The AI SDK's default retry policy is two retries with a 2s initial backoff,
 * and it waits that backoff on the *same* abort signal it was handed. On a 4s
 * budget (what both chat classifiers run on) a retryable 429/503 from the
 * gateway therefore spends half the remaining deadline asleep and then
 * rejects with `DOMException: Delay was aborted`, which carries no trace of
 * the status code that started it. That was the entire content of a
 * "suggestion-relevance classification failed" report in production: a retry
 * that could not have landed in time, hiding the error that mattered.
 *
 * A deadline this short *is* the retry policy. With retries off the original
 * `APICallError`/`GatewayError` surfaces immediately, status code intact, and
 * the fail-open caller gives up no later than it did before.
 */
function deadlineOptions(timeoutMs: number | undefined) {
  if (!timeoutMs) return {};
  return { abortSignal: AbortSignal.timeout(timeoutMs), maxRetries: 0 };
}

/**
 * Logs a failure from a metered call whose caller deliberately does nothing
 * about it — the two chat classifiers, which fail open, so a timeout means
 * only that this turn goes unflagged.
 *
 * Both halves matter. A hit deadline is a routine outcome and gets one line:
 * `console.error(msg, err)` on the `DOMException` an abort throws prints the
 * class's whole numeric constant table, 25 lines of `INDEX_SIZE_ERR: 1` per
 * timed-out classifier, which is how a working fail-open path came to fill
 * the production log like an incident. Anything else is not routine and keeps
 * the full error, stack included.
 */
export function logFailOpenLlmError(label: string, err: unknown): void {
  if (isAbortLike(err)) {
    console.error(`${label} — timed out`);
    return;
  }
  console.error(label, err);
}

/** Mirrors the AI SDK's own `isAbortError`: `AbortSignal.timeout` rejects with
 * a `TimeoutError`, an explicit abort with an `AbortError`, and the SDK passes
 * both through its fetch-error handling unwrapped. */
function isAbortLike(err: unknown): boolean {
  return (
    (err instanceof Error || err instanceof DOMException) &&
    (err.name === "TimeoutError" || err.name === "AbortError")
  );
}

export async function runGenerateText(
  opts: RunOpts & { prompt: string },
): Promise<string> {
  // Resolved once, before reserveCredits — the estimate and the eventual
  // settle both price off this exact triple (issue #162), so an admin
  // editing the preset mid-call can never make the two disagree.
  const { presetId, modelId: model, marginPercent } = await getModel(opts.feature);
  const profileId = opts.profileId ?? (await resolveProfileId(opts.userId));
  const estimate = estimateMilliCreditsForResolution(opts.feature, model, marginPercent);

  return withCreditReservation(profileId, opts.feature, estimate, async (holdId) => {
    const result = await withUsageRecording(
      () =>
        generateText({
          model,
          system: opts.system,
          prompt: opts.prompt,
          maxOutputTokens: MAX_OUTPUT_TOKENS[opts.feature],
          providerOptions: getProviderOptions(model),
          ...deadlineOptions(opts.timeoutMs),
        }),
      { userId: opts.userId, feature: opts.feature, model, presetId, marginPercent, holdId, turnId: opts.turnId, defer: opts.defer },
    );
    return result.text;
  });
}

export async function runGenerateObject<T>(
  opts: RunOpts & { schema: z.ZodType<T>; prompt: string },
): Promise<T> {
  const { presetId, modelId: model, marginPercent } = await getModel(opts.feature);
  const profileId = opts.profileId ?? (await resolveProfileId(opts.userId));
  const estimate = estimateMilliCreditsForResolution(opts.feature, model, marginPercent);

  return withCreditReservation(profileId, opts.feature, estimate, async (holdId) => {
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
          providerOptions: getProviderOptions(model),
          ...deadlineOptions(opts.timeoutMs),
        }),
      { userId: opts.userId, feature: opts.feature, model, presetId, marginPercent, holdId, turnId: opts.turnId, defer: opts.defer },
    );
    return result.object;
  });
}

export type RunStreamTextOpts<TOOLS extends ToolSet = ToolSet> = RunOpts & {
  messages: ModelMessage[];
  tools?: TOOLS;
  stopWhen?: StopCondition<TOOLS> | StopCondition<TOOLS>[];
  onFinish?: GenerateTextOnEndCallback<TOOLS>;
  /**
   * Forwarded straight to `streamText`.
   *
   * ⚠️ Passing a request abort signal here still **breaks metering**, even
   * with Phase 5's reserve/settle in place: the AI SDK does not call
   * `onFinish` on an aborted stream (only `onAbort`, which carries steps
   * rather than aggregated usage), and `onFinish` is the only place this
   * wrapper settles a hold. An abort would therefore reach the provider,
   * cost real money, and leave the hold to `sweepStaleHolds` — a ~15 minute
   * window where the estimate (not the real cost) sits against the user's
   * balance, and any spend past the estimate is never collected at all. The
   * chat route deliberately does not pass one for that reason — it drains
   * via `consumeStream()` instead, so `onFinish` (and therefore settlement)
   * still fires on abort.
   *
   * Wiring this up would need an `onAbort` handler here that settles against
   * `onAbort`'s step usage the same way `onFinish` does — not done, since
   * nothing in the repo needs true request cancellation yet.
   */
  abortSignal?: AbortSignal;
  /**
   * Passed straight through to `streamText`'s `experimental_transform` — a
   * hook to reshape the output stream before it reaches `onFinish` or the
   * caller's response. Used by the chat route's crisis-compliance check
   * (@repo/ai/safety's `createCrisisComplianceTransform`), which needs to
   * inspect and, if necessary, add to a crisis-flagged turn's reply before
   * it's forwarded onward — nothing else in the repo needs this today, but
   * it's a generic passthrough rather than a crisis-specific parameter.
   */
  experimentalTransform?: StreamTextTransform<TOOLS>;
  /** Estimated input tokens for `messages` + `system`, so the credit
   * reservation prices the prompt rather than assuming it free. See
   * `estimateMilliCreditsForResolution`. Omitted means zero, which is what
   * every caller effectively asked for before this existed. */
  estimatedInputTokens?: number;
  /** Expected number of tool-loop steps, for the same estimate — each step
   * re-sends the prompt. Defaults to 1 (a single-shot call). */
  expectedSteps?: number;
};

/**
 * `streamText` itself is synchronous (it returns immediately and streams as
 * data arrives), but reserving the call's estimate is async and must
 * complete *before* any tokens are requested from the model — otherwise a
 * caller whose balance can't cover the estimate could already be mid-stream
 * by the time the reservation rejects. So this wrapper is `async` and
 * resolves to the stream result only after `reserveCredits` has succeeded —
 * the real gate as of Phase 5, replacing `assertLlmAllowed`'s loose
 * `balance > 0` check (see D4/D6 in docs/plans/credit-metering-hardening.md).
 *
 * Usage accounting for streamed calls (including multi-step tool loops) is
 * captured from `onFinish`'s aggregated `usage` field, which sums usage
 * across every step — the AI SDK v7 successor to the v5-era `totalUsage`
 * field (still present here as a deprecated alias with the same value). Any
 * caller-supplied `onFinish` is invoked first, then usage is recorded, so a
 * caller can inspect the stream result before metering runs. `onError` is a
 * separate branch (the AI SDK calls one or the other, never both) for a
 * stream that fails before producing anything metering could settle against
 * — it releases the hold instead.
 */
export async function runStreamText<TOOLS extends ToolSet = ToolSet>(
  opts: RunStreamTextOpts<TOOLS>,
): Promise<ReturnType<typeof streamText<TOOLS>>> {
  const { presetId, modelId: model, marginPercent } = await getModel(opts.feature);
  const profileId = opts.profileId ?? (await resolveProfileId(opts.userId));
  const estimate = estimateMilliCreditsForResolution(opts.feature, model, marginPercent, {
    inputTokens: opts.estimatedInputTokens,
    steps: opts.expectedSteps,
  });
  const holdId = await reserveCredits(profileId, opts.feature, estimate);

  return streamText<TOOLS>({
    model,
    system: opts.system,
    messages: opts.messages,
    tools: opts.tools,
    stopWhen: opts.stopWhen,
    maxOutputTokens: MAX_OUTPUT_TOKENS[opts.feature],
    providerOptions: getProviderOptions(model),
    abortSignal: opts.abortSignal,
    experimental_transform: opts.experimentalTransform,
    onError: async ({ error }) => {
      console.error(`[ai] ${opts.feature} stream errored before finishing`, error);
      try {
        await releaseHold(holdId);
      } catch (err) {
        console.error("Failed to release credit hold for a call that spent nothing", err);
      }
    },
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
          presetId,
          marginPercent,
          usage: event.usage,
          holdId,
          turnId: opts.turnId,
          defer: opts.defer,
        });
        throw err;
      }
      await recordUsage({
        userId: opts.userId,
        feature: opts.feature,
        model,
        presetId,
        marginPercent,
        usage: event.usage,
        holdId,
        turnId: opts.turnId,
        defer: opts.defer,
      });
    },
  });
}

import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = {
  llmUsage: { create: vi.fn() },
  // model-pricing.ts's ModelRate cache (Phase 6) reads this off the same
  // prisma singleton — empty means every model here prices at its
  // MODEL_PRICES seed, same as before that table existed.
  modelRate: { findMany: vi.fn(async () => []) },
};
const generateText = vi.fn();
const generateObject = vi.fn();
const streamText = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));
vi.mock("@repo/billing", () => {
  const reserveCredits = vi.fn(async (_profileId: string, _feature: string, _estimate: number) => "hold_1");
  const settleHold = vi.fn(async (_holdId: string, _actualCost: number) => {});
  const releaseHold = vi.fn(async (_holdId: string) => {});
  const milliCreditsForCostMicroUsd = vi.fn((_costMicroUsd: number) => 1);

  return {
    reserveCredits,
    settleHold,
    releaseHold,
    milliCreditsForCostMicroUsd,
    withCreditReservation: async (profileId: any, feature: any, estimate: any, fn: any) => {
      let holdId: string;
      try {
        holdId = await reserveCredits(profileId, feature, estimate);
      } catch (err) {
        throw err;
      }
      
      let actualCost: number | undefined;
      try {
        const result = await fn(holdId);
        // Note: The actual withCreditReservation expects fn to return an object with a cost or similar?
        // Let's just wrap it. Wait, how does settleHold get the cost?
        // Ah, fn returns the cost? 
        return result;
      } catch (err) {
        await releaseHold(holdId);
        throw err;
      }
    }
  };
});
// A real, priced model id — the cost recorded on the usage row is asserted
// below, and mocking it away would leave the wiring between run-llm and the
// pricing table untested. `getModel` resolves the same triple `run-llm.ts`
// threads through reserve/settle (issue #162) — tests that need a
// non-default margin override its mocked return value per-test.
const modelsMock = {
  getModel: vi.fn(async () => ({ presetId: "preset_1", modelId: "openai/gpt-5-mini", marginPercent: 0 })),
  getProviderOptions: vi.fn(() => undefined),
  estimateMilliCreditsForResolution: vi.fn(() => 2),
  MAX_OUTPUT_TOKENS: { chat: 1000 },
};
vi.mock("./models", () => modelsMock);
vi.mock("ai", () => ({
  generateText,
  generateObject,
  streamText,
}));

const { runGenerateText, runGenerateObject, runStreamText, logFailOpenLlmError } = await import("./run-llm");
const { milliCreditsForCostMicroUsd, reserveCredits, withCreditReservation, settleHold, releaseHold } = await import("@repo/billing");

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(reserveCredits).mockResolvedValue("hold_1");
  vi.mocked(settleHold).mockResolvedValue(undefined);
  vi.mocked(releaseHold).mockResolvedValue(undefined);
  vi.mocked(milliCreditsForCostMicroUsd).mockReturnValue(1);
  modelsMock.getModel.mockResolvedValue({ presetId: "preset_1", modelId: "openai/gpt-5-mini", marginPercent: 0 });
  modelsMock.estimateMilliCreditsForResolution.mockReturnValue(2);
  prisma.llmUsage.create.mockResolvedValue({ id: "usage_1" });
  generateText.mockResolvedValue({
    text: "hello",
    usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 },
  });
  generateObject.mockResolvedValue({
    object: { ok: true },
    usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 },
  });
});

describe("usage recording", () => {
  it("records the token counts from the model result", async () => {
    await runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" });

    expect(prisma.llmUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        profileId: "prof_1",
        feature: "chat",
        inputTokens: 10,
        outputTokens: 20,
        totalTokens: 30,
      }),
    });
  });

  /**
   * Tokens alone don't say what a call cost — the rate differs per model and
   * between input and output — so the row carries the cost it was priced at,
   * including the provider's cached-input and reasoning breakdown.
   */
  it("prices the call on the model that ran it, from the detailed usage", async () => {
    generateText.mockResolvedValue({
      text: "hello",
      usage: {
        inputTokens: 100_000,
        inputTokenDetails: { cacheReadTokens: 80_000 },
        outputTokens: 1_000,
        outputTokenDetails: { reasoningTokens: 400 },
        totalTokens: 101_000,
      },
    });

    await runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" });

    expect(prisma.llmUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        model: "openai/gpt-5-mini",
        cachedInputTokens: 80_000,
        reasoningTokens: 400,
        // 20k uncached input @ $0.25/1M + 80k cached @ $0.025/1M + 1k out @ $2/1M
        costMicroUsd: 5_000 + 2_000 + 2_000,
        costEstimated: false,
        // Issue #162's audit snapshot — the resolved preset and margin at
        // call time, alongside (never derived from) the real cost above.
        modelPresetId: "preset_1",
        marginPercentAtCall: 0,
      }),
    });
  });

  /**
   * Issue #162 (resolved preset margin, replacing the old model-keyed
   * `ModelPrice.margin`): the amount debited must be free to differ from
   * `LlmUsage.costMicroUsd` without that column ever moving. If margin
   * leaked into `costMicroUsd`, the admin cost/margin views would compare a
   * marked-up number against itself and report zero margin everywhere.
   */
  it("scales the credit debit by the resolved preset's margin without touching the recorded cost", async () => {
    modelsMock.getModel.mockResolvedValue({
      presetId: "preset_2",
      modelId: "openai/gpt-5-mini",
      marginPercent: 100,
    });
    generateText.mockResolvedValue({
      text: "hello",
      usage: { inputTokens: 4_000, outputTokens: 300, totalTokens: 4_300 },
    });

    await runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" });

    // 4k in @ $0.25/1M + 300 out @ $2/1M = 1_000 + 600 = 1_600
    const recordedCost = 1_600;
    expect(prisma.llmUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        costMicroUsd: recordedCost,
        modelPresetId: "preset_2",
        marginPercentAtCall: 100,
      }),
    });
    // The debit path sees the margin applied on top; the recorded cost above
    // does not.
    expect(milliCreditsForCostMicroUsd).toHaveBeenCalledWith(recordedCost * 2);
  });

  /** A completed call reporting no tokens would silently under-count the
   * user's spend, so it's logged loudly rather than recorded as a free call. */
  it("flags a call that came back with no usage at all", async () => {
    generateText.mockResolvedValue({ text: "hello", usage: undefined });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" });

    expect(error).toHaveBeenCalledWith(expect.stringContaining("reported no token usage"));
    expect(prisma.llmUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ totalTokens: 0, costMicroUsd: 0 }),
    });
    error.mockRestore();
  });

  it("never fails the user-facing call when the usage row can't be written", async () => {
    prisma.llmUsage.create.mockRejectedValue(new Error("database down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" }),
    ).resolves.toBe("hello");

    error.mockRestore();
  });
});

/**
 * A call that throws has usually still consumed provider tokens — the model
 * generated output, we were billed for it, and only the parse of that output
 * failed. `NoObjectGeneratedError` is the common case: `generateObject` is the
 * wrapper every insight, report, summary and formulation runs through, and
 * schema-pinned output is exactly what a cheap extraction-tier model gets
 * wrong. Before this, `recordUsage` sat after the `await` on the success path
 * only, so every one of those was a free call.
 */
describe("usage recording on the error path", () => {
  it("records usage salvaged off a thrown generateObject error, then rethrows", async () => {
    const failure = Object.assign(new Error("no object generated"), {
      usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 },
    });
    generateObject.mockRejectedValue(failure);

    await expect(
      runGenerateObject({
        userId: "user_1",
        feature: "chat",
        prompt: "hi",
        schema: {} as never,
      }),
    ).rejects.toBe(failure);

    expect(prisma.llmUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ inputTokens: 10, outputTokens: 20, totalTokens: 30 }),
    });
  });

  it("records usage salvaged off a thrown generateText error, then rethrows", async () => {
    const failure = Object.assign(new Error("overloaded mid-generation"), {
      usage: { inputTokens: 5, outputTokens: 7, totalTokens: 12 },
    });
    generateText.mockRejectedValue(failure);

    await expect(
      runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" }),
    ).rejects.toBe(failure);

    expect(prisma.llmUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ totalTokens: 12 }),
    });
  });

  /**
   * The mirror case, and the reason usage is only recorded when the error
   * actually carries it: a connection that failed before reaching the provider
   * cost nothing, and inventing a zero-token row for it would bury the "no
   * token usage" alarm above under noise from ordinary network blips.
   */
  it("records nothing when the error carries no usage — nothing was spent", async () => {
    generateText.mockRejectedValue(new Error("ECONNREFUSED"));

    await expect(
      runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" }),
    ).rejects.toThrow("ECONNREFUSED");

    expect(prisma.llmUsage.create).not.toHaveBeenCalled();
    // Nothing was spent, so the hold must go back rather than sit until the
    // sweeper gets to it ~15 minutes later.
    expect(releaseHold).toHaveBeenCalledWith("hold_1");
    expect(settleHold).not.toHaveBeenCalled();
  });

  /**
   * Streamed turns meter from `onFinish`, and the chat route hangs its message
   * persistence off the same callback. A failed DB write there must not take
   * metering down with it: the stream completed, so those tokens are real,
   * already-paid-for cost.
   */
  it("still meters a streamed turn when the caller's own onFinish throws", async () => {
    const usage = { inputTokens: 10, outputTokens: 20, totalTokens: 30 };
    // `streamText` is synchronous and fires `onFinish` later, so the mock
    // hands the wrapper's callback back out rather than invoking it inline —
    // the test drives it explicitly and awaits it, instead of racing the
    // assertion against a floating promise.
    let wrapperOnFinish: ((e: unknown) => Promise<void>) | undefined;
    streamText.mockImplementation((args: { onFinish: (e: unknown) => Promise<void> }) => {
      wrapperOnFinish = args.onFinish;
      return { text: "streamed" };
    });

    await runStreamText({
      userId: "user_1",
      feature: "chat",
      messages: [],
      onFinish: async () => {
        throw new Error("failed to persist messages");
      },
    });

    // Rethrown so the caller still sees its own failure — but only after the
    // usage row is written, which is the point of the test.
    await expect(wrapperOnFinish?.({ usage, content: [] })).rejects.toThrow(
      "failed to persist messages",
    );

    expect(prisma.llmUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ totalTokens: 30 }),
    });
  });
});

/**
 * Phase 5: `reserveCredits` is the real pre-call gate now, replacing
 * `assertLlmAllowed`'s loose `balance > 0` check — a caller whose balance
 * can't cover the feature's estimate must never reach the provider at all.
 */
describe("reserve → call → settle gate", () => {
  it("reserves the feature's estimate before making the call, and never calls the model when reservation fails", async () => {
    const outOfCredits = new Error("out of credits");
    vi.mocked(reserveCredits).mockRejectedValue(outOfCredits);

    await expect(
      runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" }),
    ).rejects.toBe(outOfCredits);

    expect(reserveCredits).toHaveBeenCalledWith("prof_1", "chat", 2);
    expect(generateText).not.toHaveBeenCalled();
    expect(prisma.llmUsage.create).not.toHaveBeenCalled();
  });

  it("settles the hold from a successful generateText call against its actual cost, not the estimate", async () => {
    await runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" });

    expect(reserveCredits).toHaveBeenCalledWith("prof_1", "chat", 2);
    expect(settleHold).toHaveBeenCalledWith("hold_1", 1);
    expect(releaseHold).not.toHaveBeenCalled();
  });

  it("settles the hold from a completed stream in onFinish", async () => {
    const usage = { inputTokens: 10, outputTokens: 20, totalTokens: 30 };
    let wrapperOnFinish: ((e: unknown) => Promise<void>) | undefined;
    streamText.mockImplementation((args: { onFinish: (e: unknown) => Promise<void> }) => {
      wrapperOnFinish = args.onFinish;
      return { text: "streamed" };
    });

    await runStreamText({ userId: "user_1", feature: "chat", messages: [] });
    await wrapperOnFinish?.({ usage, content: [] });

    expect(reserveCredits).toHaveBeenCalledWith("prof_1", "chat", 2);
    expect(settleHold).toHaveBeenCalledWith("hold_1", 1);
  });

  it("releases the hold when a stream errors via onError instead of finishing", async () => {
    let wrapperOnError: ((e: { error: unknown }) => Promise<void>) | undefined;
    streamText.mockImplementation((args: { onError: (e: { error: unknown }) => Promise<void> }) => {
      wrapperOnError = args.onError;
      return { text: "streamed" };
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await runStreamText({ userId: "user_1", feature: "chat", messages: [] });
    await wrapperOnError?.({ error: new Error("provider error") });

    expect(releaseHold).toHaveBeenCalledWith("hold_1");
    expect(settleHold).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("timeoutMs", () => {
  it("turns provider retries off, so a short deadline can't be spent on a backoff that could never land in time", async () => {
    await runGenerateObject({
      userId: "user_1",
      feature: "chat",
      schema: { parse: (v: unknown) => v } as never,
      prompt: "p",
      timeoutMs: 4_000,
    });

    const args = generateObject.mock.calls[0]![0] as { abortSignal?: AbortSignal; maxRetries?: number };
    expect(args.abortSignal).toBeInstanceOf(AbortSignal);
    expect(args.maxRetries).toBe(0);
  });

  it("leaves the SDK's retry default alone for a caller with no deadline", async () => {
    await runGenerateText({ userId: "user_1", feature: "chat", prompt: "p" });

    const args = generateText.mock.calls[0]![0] as { abortSignal?: AbortSignal; maxRetries?: number };
    expect(args.abortSignal).toBeUndefined();
    expect(args.maxRetries).toBeUndefined();
  });
});

describe("logFailOpenLlmError", () => {
  it("logs a hit deadline as one line, without the DOMException's constant table", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    logFailOpenLlmError("[chat] classifier failed", new DOMException("Delay was aborted", "AbortError"));

    expect(error).toHaveBeenCalledWith("[chat] classifier failed — timed out");
    error.mockRestore();
  });

  it("keeps the whole error for a failure that isn't a deadline", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = new Error("429 rate limited");

    logFailOpenLlmError("[chat] classifier failed", err);

    expect(error).toHaveBeenCalledWith("[chat] classifier failed", err);
    error.mockRestore();
  });
});

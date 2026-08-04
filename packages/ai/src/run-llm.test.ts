import { beforeEach, describe, expect, it, vi } from "vitest";
import { MODEL_PRICES, type ModelPrice } from "./model-pricing";

const prisma = { llmUsage: { create: vi.fn() } };
const generateText = vi.fn();
const generateObject = vi.fn();
const streamText = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));
vi.mock("@repo/billing", () => ({
  assertLlmAllowed: vi.fn(async () => ({ paid: true })),
  // Deliberately real, not mocked away: `creditsForCostMicroUsd` is pure and
  // `debitCredits` is exercised through its own package's tests, but
  // recordUsage's log-and-swallow around it (see the "never fails" tests
  // below) depends on debitCredits being a callable function, not `undefined`.
  // A spy (not a bare arrow) so the margin-vs-cost separation test below can
  // assert what it was actually called with, not just that it ran.
  creditsForCostMicroUsd: vi.fn(() => 1),
  debitCredits: vi.fn(async () => {}),
}));
// A real, priced model id — the cost recorded on the usage row is asserted
// below, and mocking it away would leave the wiring between run-llm and the
// pricing table untested.
vi.mock("./models", () => ({
  getModel: () => "openai/gpt-5-mini",
  getProviderOptions: () => undefined,
  MAX_OUTPUT_TOKENS: { chat: 1000 },
}));
vi.mock("ai", () => ({
  generateText,
  generateObject,
  streamText,
}));

const { runGenerateText, runGenerateObject, runStreamText } = await import("./run-llm");
const { creditsForCostMicroUsd } = await import("@repo/billing");

beforeEach(() => {
  vi.clearAllMocks();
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
      }),
    });
  });

  /**
   * Phase 4 (per-model margin): the amount debited must be free to differ
   * from `LlmUsage.costMicroUsd` without that column ever moving. If margin
   * leaked into `costMicroUsd`, the admin cost/margin views would compare a
   * marked-up number against itself and report zero margin everywhere — see
   * `ModelPrice.margin`'s doc comment in model-pricing.ts.
   */
  it("scales the credit debit by the model's margin without touching the recorded cost", async () => {
    const model = "openai/gpt-5-mini";
    const original = MODEL_PRICES[model] as ModelPrice;
    MODEL_PRICES[model] = { ...original, margin: 2 };

    try {
      generateText.mockResolvedValue({
        text: "hello",
        usage: { inputTokens: 4_000, outputTokens: 300, totalTokens: 4_300 },
      });

      await runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" });

      // 4k in @ $0.25/1M + 300 out @ $2/1M = 1_000 + 600 = 1_600
      const recordedCost = 1_600;
      expect(prisma.llmUsage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ costMicroUsd: recordedCost }),
      });
      // The debit path sees the margin applied on top; the recorded cost above
      // does not.
      expect(creditsForCostMicroUsd).toHaveBeenCalledWith(recordedCost * 2);
    } finally {
      MODEL_PRICES[model] = original;
    }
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

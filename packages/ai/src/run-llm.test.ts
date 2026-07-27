import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = { llmUsage: { create: vi.fn() } };
const reportUsageToStripe = vi.fn();
const generateText = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));
vi.mock("@repo/billing", () => ({
  assertLlmAllowed: vi.fn(async () => ({ paid: true })),
  reportUsageToStripe,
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
  generateObject: vi.fn(),
  streamText: vi.fn(),
}));

const { runGenerateText } = await import("./run-llm");

/** A deferred task queue standing in for Next.js's `after()`. */
function makeDefer() {
  const tasks: Array<Promise<void>> = [];
  return {
    defer: (task: () => Promise<void>) => {
      tasks.push(task());
    },
    /** What `after()` would await before letting the instance be frozen. */
    flush: () => Promise.all(tasks),
    get count() {
      return tasks.length;
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  prisma.llmUsage.create.mockResolvedValue({ id: "usage_1" });
  generateText.mockResolvedValue({
    text: "hello",
    usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 },
  });
  reportUsageToStripe.mockResolvedValue("reported");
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

  /** A completed call reporting no tokens would silently under-count the
   * user's spend and under-report the meter, so it's logged loudly rather
   * than recorded as a free call. */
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

  /**
   * Locks in the contract `after()` depends on: the deferred task must stay
   * pending until the Stripe call settles, or the runtime is free to freeze
   * the instance mid-request. (This path was already correct — an async arrow
   * returning a promise adopts it — but nothing was enforcing it.)
   */
  it("hands `defer` a task that stays pending until the Stripe call settles", async () => {
    let settleReport: () => void = () => {};
    reportUsageToStripe.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          settleReport = () => resolve("reported");
        }),
    );

    const deferred = makeDefer();
    await runGenerateText({
      userId: "user_1",
      feature: "chat",
      prompt: "hi",
      defer: deferred.defer,
    });

    expect(deferred.count).toBe(1);
    expect(reportUsageToStripe).toHaveBeenCalledWith("usage_1");

    // The deferred task must still be pending — that is what keeps the
    // serverless instance alive.
    let flushed = false;
    const flushing = deferred.flush().then(() => {
      flushed = true;
    });
    await Promise.resolve();
    expect(flushed).toBe(false);

    settleReport();
    await flushing;
    expect(flushed).toBe(true);
  });

  /**
   * The regression this exists for: the inline branch was a bare `report();`
   * with no `await`, so the meter event was only *started* before the caller
   * returned. On serverless the instance can be frozen before it completes,
   * silently dropping the usage. The reports cron is the caller that takes
   * this path.
   */
  it("awaits the report inline when no `defer` is supplied", async () => {
    let reportFinished = false;
    reportUsageToStripe.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      reportFinished = true;
      return "reported";
    });

    await runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" });

    // By the time the call returns, the meter event has actually been sent.
    expect(reportFinished).toBe(true);
  });

  it("never fails the user-facing call when reporting to Stripe throws", async () => {
    reportUsageToStripe.mockRejectedValue(new Error("Stripe is down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      runGenerateText({ userId: "user_1", feature: "chat", prompt: "hi" }),
    ).resolves.toBe("hello");

    expect(error).toHaveBeenCalled();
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

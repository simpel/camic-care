import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = { llmUsage: { create: vi.fn() } };
const generateText = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));
vi.mock("@repo/billing", () => ({
  assertLlmAllowed: vi.fn(async () => ({ paid: true })),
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

beforeEach(() => {
  vi.clearAllMocks();
  prisma.llmUsage.create.mockResolvedValue({ id: "usage_1" });
  generateText.mockResolvedValue({
    text: "hello",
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

import { beforeEach, describe, expect, it, vi } from "vitest";

// `usageCost` resolves rates through the ModelRate cache, which reads the
// prisma singleton. Empty means every model prices at its MODEL_PRICES seed.
vi.mock("@repo/db", () => ({
  prisma: { modelRate: { findMany: vi.fn(async () => []) } },
}));

const { estimateMilliCreditsForResolution, getProviderOptions } = await import("./models");

/** A real, priced model id — mocking the pricing table away would leave the
 * wiring between the estimate and the rate chain untested. */
const MODEL = "openai/gpt-5-mini";

describe("estimateMilliCreditsForResolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prices the output side with no options, as it always did", () => {
    expect(estimateMilliCreditsForResolution("chat", MODEL, 0)).toBeGreaterThan(0);
  });

  it("treats an omitted input-token count as zero", () => {
    const implicit = estimateMilliCreditsForResolution("chat", MODEL, 0);
    const explicit = estimateMilliCreditsForResolution("chat", MODEL, 0, { inputTokens: 0 });
    expect(explicit).toBe(implicit);
  });

  it("charges more once the prompt is counted", () => {
    const outputOnly = estimateMilliCreditsForResolution("chat", MODEL, 0);
    const withPrompt = estimateMilliCreditsForResolution("chat", MODEL, 0, {
      inputTokens: 24_000,
    });
    expect(withPrompt).toBeGreaterThan(outputOnly);
  });

  it("scales with the prompt size", () => {
    const small = estimateMilliCreditsForResolution("chat", MODEL, 0, { inputTokens: 1_000 });
    const large = estimateMilliCreditsForResolution("chat", MODEL, 0, { inputTokens: 100_000 });
    expect(large).toBeGreaterThan(small);
  });

  it("scales with the expected step count", () => {
    const oneStep = estimateMilliCreditsForResolution("chat", MODEL, 0, {
      inputTokens: 10_000,
      steps: 1,
    });
    const fourSteps = estimateMilliCreditsForResolution("chat", MODEL, 0, {
      inputTokens: 10_000,
      steps: 4,
    });
    expect(fourSteps).toBeGreaterThan(oneStep);
  });

  it("floors the step count at one, so a bad value can't zero the estimate", () => {
    const baseline = estimateMilliCreditsForResolution("chat", MODEL, 0, { inputTokens: 10_000 });
    for (const steps of [0, -5, 0.2]) {
      expect(estimateMilliCreditsForResolution("chat", MODEL, 0, { inputTokens: 10_000, steps })).toBe(
        baseline,
      );
    }
  });

  it("ignores a negative input-token count rather than crediting it back", () => {
    const zero = estimateMilliCreditsForResolution("chat", MODEL, 0, { inputTokens: 0 });
    expect(estimateMilliCreditsForResolution("chat", MODEL, 0, { inputTokens: -50_000 })).toBe(zero);
  });

  it("applies margin on top of the prompt-inclusive cost", () => {
    const noMargin = estimateMilliCreditsForResolution("chat", MODEL, 0, { inputTokens: 24_000 });
    const withMargin = estimateMilliCreditsForResolution("chat", MODEL, 100, { inputTokens: 24_000 });
    expect(withMargin).toBeGreaterThan(noMargin);
  });
});

describe("getProviderOptions", () => {
  it("keeps GPT-6 off Azure, whose filter refuses suicidal disclosures", () => {
    expect(getProviderOptions("openai/gpt-6-luna")?.gateway).toEqual({ only: ["openai", "bedrock"] });
  });

  it("adds nothing for other providers", () => {
    expect(getProviderOptions("amazon/nova-micro")).toBeUndefined();
  });
});

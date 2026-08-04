import { beforeEach, describe, expect, it, vi } from "vitest";

type ModelRateRow = {
  model: string;
  input: number;
  cachedInput: number | null;
  output: number;
  calibrationFactor?: number;
};

type ModelRateUpsertArgs = {
  where: { model: string };
  create: Record<string, unknown>;
  update: Record<string, unknown>;
};

type ModelRateAdjustmentCreateArgs = { data: Record<string, unknown> };

const prisma = {
  modelRate: {
    findMany: vi.fn(async (): Promise<ModelRateRow[]> => []),
    upsert: vi.fn(async (_args: ModelRateUpsertArgs) => ({})),
  },
  modelRateAdjustment: {
    create: vi.fn(async (_args: ModelRateAdjustmentCreateArgs) => ({})),
  },
  // Never mutated by reconciliation — see the "never retroactive" tests
  // below, which assert these stay uncalled.
  llmUsage: { update: vi.fn(), updateMany: vi.fn() },
};

const getUsageCostSummary = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("@repo/db/queries", () => ({ getUsageCostSummary }));

const {
  AUTO_APPLY_DRIFT_BAND,
  MIN_SAMPLE_SIZE,
  decideApplication,
  reconcileModelRates,
} = await import("./reconciliation");
const { MODEL_PRICES } = await import("./model-pricing");

/** A model whose window comfortably clears MIN_SAMPLE_SIZE. */
const MODEL = "amazon/nova-micro";
const SAMPLE = MIN_SAMPLE_SIZE + 10;

function modeledUsage(costMicroUsd: number, calls = SAMPLE) {
  return {
    from: new Date(),
    to: new Date(),
    calls,
    totalTokens: 0,
    costMicroUsd,
    estimatedCalls: 0,
    byModel: [
      {
        model: MODEL,
        calls,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        totalTokens: 0,
        costMicroUsd,
        estimatedCalls: 0,
      },
    ],
  };
}

function gatewayWith(totalCost: number, requestCount = SAMPLE) {
  return {
    getSpendReport: vi.fn(async () => ({
      results: [{ model: MODEL, totalCost, requestCount }],
    })),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  prisma.modelRate.findMany.mockResolvedValue([]);
  prisma.modelRate.upsert.mockResolvedValue({});
  prisma.modelRateAdjustment.create.mockResolvedValue({});
});

describe("decideApplication", () => {
  it("auto-applies an increase within the drift band", () => {
    const result = decideApplication(0.1);
    expect(result.applied).toBe(true);
  });

  it("holds a decrease within the drift band for human review (asymmetric guardrail)", () => {
    const result = decideApplication(-0.1);
    expect(result.applied).toBe(false);
    expect(result.reason).toMatch(/human review/);
  });

  it("holds any drift beyond the band regardless of direction", () => {
    expect(decideApplication(AUTO_APPLY_DRIFT_BAND + 0.5).applied).toBe(false);
    expect(decideApplication(-(AUTO_APPLY_DRIFT_BAND + 0.5)).applied).toBe(false);
  });

  it("applies exactly at the band boundary (strictly-greater-than, not greater-or-equal)", () => {
    expect(decideApplication(AUTO_APPLY_DRIFT_BAND).applied).toBe(true);
  });
});

describe("reconcileModelRates", () => {
  /** The core mechanism: an observed rate beats the code seed once applied. */
  it("auto-applies an increase within band, writing a scaled ModelRate and an audited adjustment row", async () => {
    const seed = MODEL_PRICES[MODEL];
    if (!seed) throw new Error("test assumes amazon/nova-micro has a MODEL_PRICES seed");

    // Modeled (our) cost: 1,000,000 micro-USD. Observed (gateway) cost:
    // $1.10 -> 1,100,000 micro-USD equivalent -> factor 1.1, a 10% increase,
    // comfortably inside the ±25% band.
    getUsageCostSummary.mockResolvedValue(modeledUsage(1_000_000));
    const gateway = gatewayWith(1.1);

    const summary = await reconcileModelRates({ gateway });

    expect(summary.applied).toBe(1);
    expect(summary.recorded).toBe(0);
    expect(summary.skipped).toBe(0);

    expect(prisma.modelRate.upsert).toHaveBeenCalledTimes(1);
    const upsertArg = prisma.modelRate.upsert.mock.calls[0]![0];
    expect(upsertArg.where).toEqual({ model: MODEL });
    expect(upsertArg.create.input).toBeCloseTo(seed.input * 1.1);
    expect(upsertArg.create.output).toBeCloseTo(seed.output * 1.1);
    expect(upsertArg.create.calibrationFactor).toBeCloseTo(1.1);

    expect(prisma.modelRateAdjustment.create).toHaveBeenCalledTimes(1);
    const adjustmentArg = prisma.modelRateAdjustment.create.mock.calls[0]![0].data;
    expect(adjustmentArg.applied).toBe(true);
    expect(adjustmentArg.fromInput).toBeNull(); // no prior ModelRate row existed
    expect(adjustmentArg.sampleSize).toBe(SAMPLE);
  });

  /** Guardrail: bounded. A swing this large reads as a reconciliation bug,
   * not a real price change, and must never reach the balance sheet
   * unattended. */
  it("records drift beyond the ±25% band without applying it", async () => {
    getUsageCostSummary.mockResolvedValue(modeledUsage(1_000_000));
    // Factor 10x — a 900% "increase", far outside the band.
    const gateway = gatewayWith(10);

    const summary = await reconcileModelRates({ gateway });

    expect(summary.applied).toBe(0);
    expect(summary.recorded).toBe(1);
    expect(prisma.modelRate.upsert).not.toHaveBeenCalled();
    expect(prisma.modelRateAdjustment.create).toHaveBeenCalledTimes(1);
    const adjustmentArg = prisma.modelRateAdjustment.create.mock.calls[0]![0].data;
    expect(adjustmentArg.applied).toBe(false);
    expect(adjustmentArg.reason).toMatch(/exceeds/);
  });

  /** Guardrail: asymmetric. A within-band decrease is real evidence but is
   * never auto-applied by default — it gives margin away, so it's held for
   * a human instead of taking effect silently. */
  it("records a within-band decrease without applying it", async () => {
    getUsageCostSummary.mockResolvedValue(modeledUsage(1_000_000));
    // Factor 0.9 -> a 10% decrease, inside the band but never auto-applied.
    const gateway = gatewayWith(0.9);

    const summary = await reconcileModelRates({ gateway });

    expect(summary.applied).toBe(0);
    expect(summary.recorded).toBe(1);
    expect(prisma.modelRate.upsert).not.toHaveBeenCalled();
    const adjustmentArg = prisma.modelRateAdjustment.create.mock.calls[0]![0].data;
    expect(adjustmentArg.applied).toBe(false);
    expect(adjustmentArg.reason).toMatch(/human review/);
  });

  /** Guardrail: minimum sample. A handful of calls (well under
   * MIN_SAMPLE_SIZE) must not move a rate every other user's calls are
   * priced against — this asserts the below-threshold model writes
   * *nothing*, not even a recorded-for-review row. */
  it("does not recalibrate off a below-threshold sample", async () => {
    const tinySample = MIN_SAMPLE_SIZE - 1;
    getUsageCostSummary.mockResolvedValue(modeledUsage(1_000_000, tinySample));
    const gateway = gatewayWith(1.1, tinySample);

    const summary = await reconcileModelRates({ gateway });

    expect(summary.applied).toBe(0);
    expect(summary.recorded).toBe(0);
    expect(summary.skipped).toBe(1);
    expect(prisma.modelRate.upsert).not.toHaveBeenCalled();
    expect(prisma.modelRateAdjustment.create).not.toHaveBeenCalled();
  });

  /** The plan's "never retroactive" invariant, already true of LlmUsage
   * elsewhere — this pins that reconciliation, which is the one process with
   * both the gateway's numbers and the local ones in hand at the same time,
   * never writes back into LlmUsage even indirectly. */
  it("never touches LlmUsage rows, applied or not", async () => {
    getUsageCostSummary.mockResolvedValue(modeledUsage(1_000_000));
    const gateway = gatewayWith(1.1);

    await reconcileModelRates({ gateway });

    expect(prisma.llmUsage.update).not.toHaveBeenCalled();
    expect(prisma.llmUsage.updateMany).not.toHaveBeenCalled();
  });

  it("scales a model's existing ModelRate (not the seed) when one already exists, compounding calibrationFactor", async () => {
    prisma.modelRate.findMany.mockResolvedValue([
      { model: MODEL, input: 1, cachedInput: null, output: 4, calibrationFactor: 2 },
    ]);
    getUsageCostSummary.mockResolvedValue(modeledUsage(1_000_000));
    const gateway = gatewayWith(1.1); // +10%, within band

    await reconcileModelRates({ gateway });

    const upsertArg = prisma.modelRate.upsert.mock.calls[0]![0];
    expect(upsertArg.update.input).toBeCloseTo(1 * 1.1);
    expect(upsertArg.update.output).toBeCloseTo(4 * 1.1);
    // Cumulative: 2 (already-applied history) x 1.1 (this window) = 2.2.
    expect(upsertArg.update.calibrationFactor).toBeCloseTo(2.2);
    const adjustmentArg = prisma.modelRateAdjustment.create.mock.calls[0]![0].data;
    expect(adjustmentArg.fromInput).toBe(1);
  });

  it("skips a model with no local usage to compare the gateway's spend against", async () => {
    getUsageCostSummary.mockResolvedValue({
      from: new Date(),
      to: new Date(),
      calls: 0,
      totalTokens: 0,
      costMicroUsd: 0,
      estimatedCalls: 0,
      byModel: [],
    });
    const gateway = gatewayWith(1.1);

    const summary = await reconcileModelRates({ gateway });

    expect(summary.skipped).toBe(1);
    expect(prisma.modelRate.upsert).not.toHaveBeenCalled();
    expect(prisma.modelRateAdjustment.create).not.toHaveBeenCalled();
  });
});

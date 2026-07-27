import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = {
  llmUsage: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  billingAccount: { findUnique: vi.fn() },
  stripeWebhookEvent: { deleteMany: vi.fn(), count: vi.fn() },
};
const meterEventsCreate = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("./stripe", () => ({
  getStripe: () => ({ billing: { meterEvents: { create: meterEventsCreate } } }),
}));

const { reportUsageToStripe, sweepUnreportedUsage, pruneWebhookEventLog } = await import("./meter");

const DAY_MS = 24 * 60 * 60 * 1000;

/** A usage row as stored, with sensible defaults a test can override. */
function usageRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "usage_1",
    profileId: "prof_1",
    totalTokens: 1234,
    // What the meter counts is the modeled cost of the call, not its tokens.
    costMicroUsd: 4321,
    reportedToStripeAt: null,
    unreportableAt: null,
    reportAttempts: 0,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  prisma.billingAccount.findUnique.mockResolvedValue({ stripeCustomerId: "cus_1" });
  prisma.llmUsage.update.mockResolvedValue({});
  meterEventsCreate.mockResolvedValue({});
});

describe("reportUsageToStripe", () => {
  it("sends the row id as the meter event identifier, so a retry can't double-bill", async () => {
    prisma.llmUsage.findUnique.mockResolvedValue(usageRow());

    await expect(reportUsageToStripe("usage_1")).resolves.toBe("reported");

    expect(meterEventsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: "usage_1",
        payload: expect.objectContaining({ stripe_customer_id: "cus_1", value: "4321" }),
      }),
    );
  });

  /** Rows written before cost accounting existed have nothing to bill and no
   * way to reconstruct it — they're marked handled instead of failing on every
   * sweep forever. */
  it("skips (and retires) a row with no modeled cost", async () => {
    prisma.llmUsage.findUnique.mockResolvedValue(usageRow({ costMicroUsd: null }));

    await expect(reportUsageToStripe("usage_1")).resolves.toBe("skipped");

    expect(meterEventsCreate).not.toHaveBeenCalled();
    expect(prisma.llmUsage.update).toHaveBeenCalledWith({
      where: { id: "usage_1" },
      data: { reportedToStripeAt: expect.any(Date) },
    });
  });

  it("is a no-op for a row already reported", async () => {
    prisma.llmUsage.findUnique.mockResolvedValue(usageRow({ reportedToStripeAt: new Date() }));

    await expect(reportUsageToStripe("usage_1")).resolves.toBe("skipped");
    expect(meterEventsCreate).not.toHaveBeenCalled();
  });

  it("never retries a row already retired as unreportable", async () => {
    prisma.llmUsage.findUnique.mockResolvedValue(usageRow({ unreportableAt: new Date() }));

    await expect(reportUsageToStripe("usage_1")).resolves.toBe("skipped");
    expect(meterEventsCreate).not.toHaveBeenCalled();
  });

  it("retires a row older than Stripe's 35-day backdating window instead of calling Stripe", async () => {
    prisma.llmUsage.findUnique.mockResolvedValue(
      usageRow({ createdAt: new Date(Date.now() - 40 * DAY_MS) }),
    );

    await expect(reportUsageToStripe("usage_1")).resolves.toBe("unreportable");

    expect(meterEventsCreate).not.toHaveBeenCalled();
    expect(prisma.llmUsage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ unreportableAt: expect.any(Date) }),
      }),
    );
  });

  it("counts a transient Stripe failure without retiring the row", async () => {
    prisma.llmUsage.findUnique.mockResolvedValue(usageRow({ reportAttempts: 0 }));
    meterEventsCreate.mockRejectedValue(new Error("503 from Stripe"));

    await expect(reportUsageToStripe("usage_1")).resolves.toBe("failed");

    expect(prisma.llmUsage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ reportAttempts: 1 }),
      }),
    );
  });

  it("retires a row once it exhausts its retry budget", async () => {
    prisma.llmUsage.findUnique.mockResolvedValue(usageRow({ reportAttempts: 4 }));
    meterEventsCreate.mockRejectedValue(new Error("still failing"));

    await expect(reportUsageToStripe("usage_1")).resolves.toBe("unreportable");

    expect(prisma.llmUsage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ unreportableAt: expect.any(Date) }),
      }),
    );
  });

  it("marks a row handled when the profile has no Stripe customer, so the sweep stops seeing it", async () => {
    prisma.llmUsage.findUnique.mockResolvedValue(usageRow());
    prisma.billingAccount.findUnique.mockResolvedValue(null);

    await expect(reportUsageToStripe("usage_1")).resolves.toBe("skipped");

    expect(meterEventsCreate).not.toHaveBeenCalled();
    expect(prisma.llmUsage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ reportedToStripeAt: expect.any(Date) }),
      }),
    );
  });
});

describe("sweepUnreportedUsage", () => {
  /**
   * The regression this exists for: the sweep used to `await` each row with
   * no error handling, oldest-first. One permanently failing row at the head
   * of the queue threw out of the loop on every run and silently stopped all
   * metered billing — every row behind it was never reported again.
   */
  it("keeps reporting the remaining rows when one row fails hard", async () => {
    prisma.llmUsage.findMany.mockResolvedValue([{ id: "bad" }, { id: "good_1" }, { id: "good_2" }]);
    prisma.llmUsage.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(usageRow({ id: where.id })),
    );
    // The poison pill: a row whose Stripe call always throws.
    meterEventsCreate.mockImplementation((args: { identifier: string }) =>
      args.identifier === "bad"
        ? Promise.reject(new Error("permanently rejected"))
        : Promise.resolve({}),
    );

    const result = await sweepUnreportedUsage(10);

    expect(result.processed).toBe(3);
    expect(result.reported).toBe(2);
    expect(result.failed).toBe(1);
    // Both good rows reached Stripe despite the bad one being first.
    expect(meterEventsCreate).toHaveBeenCalledTimes(3);
  });

  it("survives a row that throws a local (non-Stripe) error", async () => {
    prisma.llmUsage.findMany.mockResolvedValue([{ id: "explodes" }, { id: "good" }]);
    prisma.llmUsage.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      where.id === "explodes"
        ? Promise.reject(new Error("database connection lost"))
        : Promise.resolve(usageRow({ id: where.id })),
    );

    const result = await sweepUnreportedUsage(10);

    expect(result.failed).toBe(1);
    expect(result.reported).toBe(1);
  });

  it("only considers rows that are unreported, un-retired and settled", async () => {
    prisma.llmUsage.findMany.mockResolvedValue([]);

    await sweepUnreportedUsage(50);

    expect(prisma.llmUsage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          reportedToStripeAt: null,
          unreportableAt: null,
          createdAt: { lt: expect.any(Date) },
        }),
        take: 50,
        // Stable ordering — createdAt alone isn't unique, and the cursor
        // between batches would skip or repeat rows that share a timestamp.
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    );
  });

  it("flags a full page so the caller knows the backlog isn't drained", async () => {
    prisma.llmUsage.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    prisma.llmUsage.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(usageRow({ id: where.id })),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await sweepUnreportedUsage(2);
    expect(result.moreAvailable).toBe(true);
  });

  /**
   * The cron can only run daily (plan limit), so a single invocation is the
   * only chance to clear a backlog until tomorrow. It has to keep pulling
   * batches rather than take one capped page and stop.
   */
  it("drains across multiple batches in one run", async () => {
    prisma.llmUsage.findMany
      .mockResolvedValueOnce([{ id: "a1" }, { id: "a2" }])
      .mockResolvedValueOnce([{ id: "b1" }, { id: "b2" }])
      .mockResolvedValueOnce([{ id: "c1" }]); // short page ⇒ drained
    prisma.llmUsage.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(usageRow({ id: where.id })),
    );

    const result = await sweepUnreportedUsage(100, { batchSize: 2 });

    expect(result.processed).toBe(5);
    expect(result.reported).toBe(5);
    expect(result.moreAvailable).toBe(false);
    expect(prisma.llmUsage.findMany).toHaveBeenCalledTimes(3);
  });

  /**
   * A failed row still matches the sweep's where-clause. Without a cursor the
   * next batch would re-select it forever and the drain loop would spin.
   */
  it("walks batches with a cursor so a failing row can't be re-selected", async () => {
    prisma.llmUsage.findMany
      .mockResolvedValueOnce([{ id: "a1" }, { id: "a2" }])
      .mockResolvedValueOnce([]);
    prisma.llmUsage.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(usageRow({ id: where.id })),
    );

    await sweepUnreportedUsage(100, { batchSize: 2 });

    // First query has no cursor; the second resumes after the last row seen.
    expect(prisma.llmUsage.findMany.mock.calls[0]![0]).not.toHaveProperty("cursor");
    expect(prisma.llmUsage.findMany.mock.calls[1]![0]).toMatchObject({
      cursor: { id: "a2" },
      skip: 1,
    });
  });

  it("stops at maxRows and reports the backlog as outstanding", async () => {
    prisma.llmUsage.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    prisma.llmUsage.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(usageRow({ id: where.id })),
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await sweepUnreportedUsage(4, { batchSize: 2 });

    expect(result.processed).toBe(4);
    expect(result.moreAvailable).toBe(true);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("work outstanding"));
    error.mockRestore();
  });

  it("stops when the time budget is exhausted", async () => {
    prisma.llmUsage.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    prisma.llmUsage.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(usageRow({ id: where.id })),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    // A zero budget means the first batch is never started.
    const result = await sweepUnreportedUsage(1000, { batchSize: 2, timeBudgetMs: 0 });

    expect(result.processed).toBe(0);
    expect(result.moreAvailable).toBe(true);
    expect(prisma.llmUsage.findMany).not.toHaveBeenCalled();
  });
});

describe("pruneWebhookEventLog", () => {
  it("deletes only completed rows past the retention window", async () => {
    prisma.stripeWebhookEvent.deleteMany.mockResolvedValue({ count: 7 });
    prisma.stripeWebhookEvent.count.mockResolvedValue(0);

    await expect(pruneWebhookEventLog()).resolves.toBe(7);

    expect(prisma.stripeWebhookEvent.deleteMany).toHaveBeenCalledWith({
      where: { completedAt: { not: null, lt: expect.any(Date) } },
    });
  });

  it("keeps claimed-but-incomplete rows, since they are the evidence of a failure", async () => {
    prisma.stripeWebhookEvent.deleteMany.mockResolvedValue({ count: 0 });
    prisma.stripeWebhookEvent.count.mockResolvedValue(3);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await pruneWebhookEventLog();

    expect(error).toHaveBeenCalledWith(expect.stringContaining("never completed"));
    error.mockRestore();
  });
});

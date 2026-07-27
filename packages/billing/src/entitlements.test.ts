import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BASE_PRICE_USD_CENTS,
  INCLUDED_USAGE_MICRO_USD,
  OVERAGE_CAP_CHOICES_CENTS,
  maxPeriodChargeCents,
  usageCapMicroUsd,
} from "./plans";

const prisma = {
  user: { findUnique: vi.fn() },
  subscription: { findUnique: vi.fn() },
  billingAccount: { findUnique: vi.fn() },
  freePaidTier: { findUnique: vi.fn() },
  llmUsage: { aggregate: vi.fn() },
};

vi.mock("@repo/db", () => ({ prisma, Prisma: {} }));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));

const { getEntitlements, compedPeriod } = await import("./entitlements");

beforeEach(() => {
  vi.clearAllMocks();
  prisma.user.findUnique.mockResolvedValue({ email: "someone@example.com" });
  prisma.subscription.findUnique.mockResolvedValue(null);
  prisma.billingAccount.findUnique.mockResolvedValue(null);
  prisma.freePaidTier.findUnique.mockResolvedValue(null);
  prisma.llmUsage.aggregate.mockResolvedValue({ _sum: { totalTokens: 0 } });
});

describe("compedPeriod", () => {
  it("anchors a monthly window on the grant date", () => {
    const { start, end } = compedPeriod(
      new Date("2026-01-10T09:30:00Z"),
      new Date("2026-03-15T00:00:00Z"),
    );
    expect(start.toISOString()).toBe("2026-03-10T09:30:00.000Z");
    expect(end.toISOString()).toBe("2026-04-10T09:30:00.000Z");
  });

  it("puts `now` inside the window when it falls before the anniversary day", () => {
    const now = new Date("2026-03-05T00:00:00Z");
    const { start, end } = compedPeriod(new Date("2026-01-10T00:00:00Z"), now);
    expect(start.getTime()).toBeLessThanOrEqual(now.getTime());
    expect(end.getTime()).toBeGreaterThan(now.getTime());
    expect(start.toISOString()).toBe("2026-02-10T00:00:00.000Z");
  });

  it("clamps a month-end anchor instead of overflowing into the next month", () => {
    // Plain setUTCMonth turns 31 Jan + 1 month into 3 March, which would both
    // overshoot the reset date and make the window 31 days long. An
    // anniversary should land on the last day of a short month.
    const { start, end } = compedPeriod(
      new Date("2026-01-31T00:00:00Z"),
      new Date("2026-02-20T00:00:00Z"),
    );
    expect(start.toISOString()).toBe("2026-01-31T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-02-28T00:00:00.000Z");
  });

  it("always produces a window containing `now`", () => {
    // Property check across a year of grant dates, including month ends.
    const now = new Date("2026-07-25T12:00:00Z");
    for (let day = 1; day <= 31; day++) {
      for (const month of [0, 1, 3, 11]) {
        const grantedAt = new Date(Date.UTC(2025, month, day, 8, 0, 0));
        if (grantedAt.getUTCDate() !== day) continue; // skip invalid dates
        const { start, end } = compedPeriod(grantedAt, now);
        expect(start.getTime(), `grant ${grantedAt.toISOString()}`).toBeLessThanOrEqual(
          now.getTime(),
        );
        expect(end.getTime(), `grant ${grantedAt.toISOString()}`).toBeGreaterThan(now.getTime());
      }
    }
  });

  it("returns the first window on the grant day itself", () => {
    const grantedAt = new Date("2026-05-04T12:00:00Z");
    const { start, end } = compedPeriod(grantedAt, grantedAt);
    expect(start.toISOString()).toBe(grantedAt.toISOString());
    expect(end.toISOString()).toBe("2026-06-04T12:00:00.000Z");
  });
});

describe("getEntitlements", () => {
  it("gives a free user no paid access and no allowance", async () => {
    const result = await getEntitlements("user_1");

    expect(result.paid).toBe(false);
    expect(result.canUseLlm).toBe(false);
    // No period, so no reason to run the (expensive) usage aggregate.
    expect(prisma.llmUsage.aggregate).not.toHaveBeenCalled();
  });

  it("counts a subscriber's usage cost against the included allowance", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.llmUsage.aggregate.mockResolvedValue({
      _sum: { costMicroUsd: 1_000_000, totalTokens: 500_000 },
    });

    const result = await getEntitlements("user_1");

    expect(result.paid).toBe(true);
    expect(result.usedUsageMicroUsd).toBe(1_000_000);
    expect(result.remainingUsageMicroUsd).toBe(INCLUDED_USAGE_MICRO_USD - 1_000_000);
    expect(result.canUseLlm).toBe(true);
    // Tokens still reported, but they are not what gates access.
    expect(result.usedTokens).toBe(500_000);
  });

  /**
   * The gate is denominated in cost, so a token count can't be what decides
   * it: the same 2M tokens is worth cents on the extraction tier and dollars
   * on a conversation-tier model.
   */
  it("ignores a large token count when the cost is small", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({ overageOptIn: false });
    prisma.llmUsage.aggregate.mockResolvedValue({
      _sum: { costMicroUsd: 80_000, totalTokens: 50_000_000 },
    });

    const result = await getEntitlements("user_1");

    expect(result.canUseLlm).toBe(true);
    expect(result.remainingUsageMicroUsd).toBe(INCLUDED_USAGE_MICRO_USD - 80_000);
  });

  it("blocks a subscriber who is out of usage and hasn't opted into overage", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({ overageOptIn: false });
    prisma.llmUsage.aggregate.mockResolvedValue({
      _sum: { costMicroUsd: INCLUDED_USAGE_MICRO_USD, totalTokens: 1_000 },
    });

    const result = await getEntitlements("user_1");

    expect(result.paid).toBe(true);
    expect(result.remainingUsageMicroUsd).toBe(0);
    expect(result.canUseLlm).toBe(false);
  });

  it("lets an opted-in subscriber past the allowance, up to their chosen limit", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({
      overageOptIn: true,
      overageCapCents: 1_000,
    });
    prisma.llmUsage.aggregate.mockResolvedValue({
      _sum: { costMicroUsd: INCLUDED_USAGE_MICRO_USD + 1, totalTokens: 1_000 },
    });

    const result = await getEntitlements("user_1");

    expect(result.canUseLlm).toBe(true);
    expect(result.limitReason).toBe("none");
    expect(result.usageCapMicroUsd).toBe(usageCapMicroUsd(1_000));
    expect(result.maxPeriodChargeCents).toBe(maxPeriodChargeCents(1_000));
  });

  /**
   * The ceiling that makes opting in safe: metered billing with nothing to
   * stop it would let one heavy period invoice several times the plan price,
   * which is the wrong way round for a $9 consumer subscription.
   */
  it("stops an opted-in subscriber at the limit they chose", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({
      overageOptIn: true,
      overageCapCents: 1_000,
    });
    prisma.llmUsage.aggregate.mockResolvedValue({
      _sum: { costMicroUsd: usageCapMicroUsd(1_000), totalTokens: 1_000 },
    });

    const result = await getEntitlements("user_1");

    expect(result.canUseLlm).toBe(false);
    // Distinguishable from running out of *included* usage: there's no
    // "turn on extra usage" to suggest here.
    expect(result.limitReason).toBe("cap");
  });

  /** An opted-in row with no stored limit shouldn't exist, but reading it as
   * "no limit" would be the one unrecoverable interpretation. */
  it("treats a missing limit as the smallest one, not as unlimited", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({ overageOptIn: true });
    prisma.llmUsage.aggregate.mockResolvedValue({
      _sum: { costMicroUsd: INCLUDED_USAGE_MICRO_USD * 10, totalTokens: 1_000 },
    });

    const result = await getEntitlements("user_1");

    expect(result.overageCapCents).toBe(Math.min(...OVERAGE_CAP_CHOICES_CENTS));
    expect(result.canUseLlm).toBe(false);
  });

  it("reports no cap at all while extra usage is off", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({ overageOptIn: false });
    prisma.llmUsage.aggregate.mockResolvedValue({
      _sum: { costMicroUsd: 1_000, totalTokens: 1_000 },
    });

    const result = await getEntitlements("user_1");

    expect(result.overageCapCents).toBeNull();
    expect(result.usageCapMicroUsd).toBeNull();
    // Nothing beyond the plan price can be charged.
    expect(result.maxPeriodChargeCents).toBe(BASE_PRICE_USD_CENTS);
  });

  /**
   * The regression this exists for: a FreePaidTier grant has no Subscription
   * and therefore no billing period, so the usage aggregate was skipped
   * entirely. Usage stayed 0 and the remaining allowance stayed full forever
   * — comped accounts could spend without limit.
   */
  describe("comped (FreePaidTier) access", () => {
    beforeEach(() => {
      prisma.freePaidTier.findUnique.mockResolvedValue({
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      });
    });

    it("is paid, and marked as comped", async () => {
      const result = await getEntitlements("user_1");
      expect(result.paid).toBe(true);
      expect(result.compedAccess).toBe(true);
    });

    it("gets a synthetic period so usage is actually counted", async () => {
      prisma.llmUsage.aggregate.mockResolvedValue({
        _sum: { costMicroUsd: 750_000, totalTokens: 400_000 },
      });

      const result = await getEntitlements("user_1");

      expect(prisma.llmUsage.aggregate).toHaveBeenCalled();
      expect(result.periodStart).toBeInstanceOf(Date);
      expect(result.periodEnd).toBeInstanceOf(Date);
      expect(result.usedUsageMicroUsd).toBe(750_000);
    });

    it("is capped at the same allowance rather than being unlimited", async () => {
      prisma.llmUsage.aggregate.mockResolvedValue({
        _sum: { costMicroUsd: INCLUDED_USAGE_MICRO_USD + 1, totalTokens: 1_000 },
      });

      const result = await getEntitlements("user_1");

      expect(result.remainingUsageMicroUsd).toBe(0);
      expect(result.canUseLlm).toBe(false);
    });
  });

  it("treats an admin email as informational only, never as paid access", async () => {
    process.env.ADMIN_EMAILS = "someone@example.com";
    vi.resetModules();
    const { getEntitlements: fresh } = await import("./entitlements");

    const result = await fresh("user_1");

    expect(result.isAdmin).toBe(true);
    expect(result.paid).toBe(false);
    delete process.env.ADMIN_EMAILS;
  });
});

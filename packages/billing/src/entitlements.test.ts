import { beforeEach, describe, expect, it, vi } from "vitest";
import { CREDIT_COST_MICRO_USD } from "./plans";

const prisma = {
  user: { findUnique: vi.fn() },
  subscription: { findUnique: vi.fn() },
  billingAccount: { findUnique: vi.fn(), updateMany: vi.fn() },
};

vi.mock("@repo/db", () => ({ prisma, Prisma: {} }));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));

const { getEntitlements, assertLlmAllowed, creditsForCostMicroUsd, debitCredits } = await import(
  "./entitlements"
);
const { UsageLimitError } = await import("./errors");

beforeEach(() => {
  vi.clearAllMocks();
  prisma.user.findUnique.mockResolvedValue({ role: "user" });
  prisma.subscription.findUnique.mockResolvedValue(null);
  prisma.billingAccount.findUnique.mockResolvedValue(null);
});

describe("getEntitlements", () => {
  it("gives a user with no credits no LLM access", async () => {
    const result = await getEntitlements("user_1");

    expect(result.creditsBalance).toBe(0);
    expect(result.canUseLlm).toBe(false);
    expect(result.limitReason).toBe("no_credits");
    await expect(assertLlmAllowed("user_1")).rejects.toBeInstanceOf(UsageLimitError);
  });

  it("allows LLM use with a positive credits balance", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({ creditsBalance: 100 });

    const result = await getEntitlements("user_1");

    expect(result.creditsBalance).toBe(100);
    expect(result.canUseLlm).toBe(true);
    expect(result.limitReason).toBe("none");
  });

  it("blocks a subscriber whose credits balance has hit zero", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({ creditsBalance: 0 });

    const result = await getEntitlements("user_1");

    expect(result.canUseLlm).toBe(false);
    expect(result.limitReason).toBe("no_credits");
    await expect(assertLlmAllowed("user_1")).rejects.toBeInstanceOf(UsageLimitError);
  });

  /**
   * There's no free/paid feature split anymore — access isn't gated on
   * subscription status at all, only on `creditsBalance`. A canceled
   * subscriber sitting on leftover credits still passes this gate (credits
   * are the only wall); `debitCredits`'s atomic conditional decrement is what
   * ultimately stops spend once the balance is actually exhausted.
   */
  it("allows LLM use for a canceled subscription as long as credits remain", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "canceled",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({ creditsBalance: 40 });

    const result = await getEntitlements("user_1");

    expect(result.creditsBalance).toBe(40);
    expect(result.canUseLlm).toBe(true);
    await expect(assertLlmAllowed("user_1")).resolves.toMatchObject({ canUseLlm: true });
  });

  it("treats the admin role as informational only, never as a credits grant", async () => {
    prisma.user.findUnique.mockResolvedValue({ role: "admin" });

    const result = await getEntitlements("user_1");

    expect(result.isAdmin).toBe(true);
    expect(result.canUseLlm).toBe(false);
  });
});

describe("creditsForCostMicroUsd", () => {
  it("rounds a fractional credit up rather than undercharging", () => {
    expect(creditsForCostMicroUsd(CREDIT_COST_MICRO_USD)).toBe(1);
    expect(creditsForCostMicroUsd(CREDIT_COST_MICRO_USD + 1)).toBe(2);
    expect(creditsForCostMicroUsd(1)).toBe(1);
    expect(creditsForCostMicroUsd(0)).toBe(0);
  });
});

describe("debitCredits", () => {
  it("decrements the balance when there's enough to cover the debit", async () => {
    prisma.billingAccount.updateMany.mockResolvedValue({ count: 1 });

    await debitCredits("prof_1", 30);

    expect(prisma.billingAccount.updateMany).toHaveBeenCalledWith({
      where: { profileId: "prof_1", creditsBalance: { gte: 30 } },
      data: { creditsBalance: { decrement: 30 } },
    });
  });

  /**
   * A debit that lands exactly on the balance (balance === cost) must
   * succeed once — the `gte` comparator, not `gt`, is what makes "debit to
   * exactly zero" a legal, allowed operation rather than an off-by-one block.
   */
  it("allows a debit that brings the balance to exactly zero", async () => {
    prisma.billingAccount.updateMany.mockResolvedValue({ count: 1 });

    await expect(debitCredits("prof_1", 50)).resolves.toBeUndefined();
    expect(prisma.billingAccount.updateMany).toHaveBeenCalledWith({
      where: { profileId: "prof_1", creditsBalance: { gte: 50 } },
      data: { creditsBalance: { decrement: 50 } },
    });
  });

  /**
   * Guards against the balance going negative: once a prior debit (this
   * request or a concurrent one) has already brought the row below `credits`,
   * the conditional `WHERE creditsBalance >= :cost` matches zero rows —
   * `updateMany`'s `count` is the "rows affected" signal the plan's raw-SQL
   * version gets from the driver. No row is written, so this must block via
   * `UsageLimitError` rather than let the decrement apply and go negative.
   */
  it("blocks without decrementing when the balance is insufficient — never goes negative", async () => {
    prisma.billingAccount.updateMany.mockResolvedValue({ count: 0 });

    await expect(debitCredits("prof_1", 10)).rejects.toBeInstanceOf(UsageLimitError);
    expect(prisma.billingAccount.updateMany).toHaveBeenCalledWith({
      where: { profileId: "prof_1", creditsBalance: { gte: 10 } },
      data: { creditsBalance: { decrement: 10 } },
    });
  });

  it("is a no-op for a zero-cost call", async () => {
    await debitCredits("prof_1", 0);
    expect(prisma.billingAccount.updateMany).not.toHaveBeenCalled();
  });
});

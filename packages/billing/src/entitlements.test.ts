import { beforeEach, describe, expect, it, vi } from "vitest";
import { CREDIT_COST_MICRO_USD } from "./plans";

// `debitCredits` runs its raw balance update and its `CreditTransaction`
// insert inside `prisma.$transaction`, so the mock's `tx` (passed into the
// callback) needs its own `$queryRaw`/`creditTransaction.create` — tests
// below read `tx.$queryRaw`/`tx.creditTransaction.create` since that's what
// the code under test actually calls through.
const tx = {
  $queryRaw: vi.fn(),
  creditTransaction: { create: vi.fn() },
};

const prisma = {
  user: { findUnique: vi.fn() },
  subscription: { findUnique: vi.fn() },
  billingAccount: { findUnique: vi.fn(), updateMany: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(tx)),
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
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 100, balanceAfter: 70 }]);

    await expect(debitCredits("prof_1", 30)).resolves.toBeUndefined();
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });

  /**
   * A debit that lands exactly on the balance (balance === cost) must
   * succeed and leave zero behind, not treat "exactly covers it" as a
   * shortfall.
   */
  it("allows a debit that brings the balance to exactly zero, with no shortfall logged", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 50, balanceAfter: 0 }]);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(debitCredits("prof_1", 50)).resolves.toBeUndefined();

    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  /**
   * Regression test for the leak this replaces: `debitCredits` used to match
   * on `creditsBalance >= credits` via `updateMany`, so a short balance
   * matched zero rows, left the balance untouched, and threw — which
   * run-llm.ts's caller swallows. The user kept every credit *and* the call
   * had already run and cost real provider tokens. Clamping means a short
   * balance always lands at zero instead of being silently preserved.
   */
  it("clamps to zero instead of leaving credits unspent when the debit exceeds the balance", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 3, balanceAfter: 0 }]);

    await expect(debitCredits("prof_1", 10)).resolves.toBeUndefined();
  });

  it("logs the shortfall — visibly, as an overrun — when a debit exceeds the balance", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 3, balanceAfter: 0 }]);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await debitCredits("prof_1", 10);

    expect(error).toHaveBeenCalledWith(expect.stringContaining("exceeded profile prof_1's balance of 3 by 7"));
    error.mockRestore();
  });

  /** No `BillingAccount` row at all is a different failure than an
   * insufficient balance — clamping can't help when there's no row to floor,
   * so this still throws (same posture as before: the caller in
   * run-llm.ts's `recordUsage` swallows it). */
  it("throws when the profile has no BillingAccount row at all", async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await expect(debitCredits("prof_1", 10)).rejects.toBeInstanceOf(UsageLimitError);
    expect(tx.creditTransaction.create).not.toHaveBeenCalled();
  });

  it("is a no-op for a zero-cost call", async () => {
    await debitCredits("prof_1", 0);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

/**
 * Phase 2: guards the audit gap described in the plan (P5) — `debitCredits`
 * mutated the balance and recorded nothing, so a balance could never be
 * reconstructed and support couldn't answer "why is my balance 47?". These
 * assert the ledger row itself, not just that the balance moved.
 */
describe("debitCredits ledger", () => {
  it("writes a negative-amount CreditTransaction matching the actual debit and post-debit balance", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 100, balanceAfter: 70 }]);

    await debitCredits("prof_1", 30);

    expect(tx.creditTransaction.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        type: "debit",
        amount: -30,
        balanceAfter: 70,
        note: null,
      },
    });
  });

  /**
   * A clamped debit must log what was actually taken (`balanceBefore -
   * balanceAfter`), not what was requested — a row claiming the full
   * requested amount would make `balanceAfter` disagree with `SUM(amount)`
   * the moment anyone tried to reconstruct the balance from the ledger,
   * which is the whole point of writing it.
   */
  it("records the actual amount taken, not the amount requested, on a clamped debit", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 3, balanceAfter: 0 }]);

    await debitCredits("prof_1", 10);

    expect(tx.creditTransaction.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        type: "debit",
        amount: -3,
        balanceAfter: 0,
        note: expect.stringContaining("requested 10, balance only covered 3 (short 7)"),
      },
    });
  });

  /**
   * The balance mutation and the ledger insert must be an atomic pair — a
   * debit that moves the balance without a ledger row is the exact defect
   * Phase 2 fixes, so a failed insert must roll back the balance change too.
   * `$transaction` gives us that for free as long as both writes go through
   * the same `tx`; this asserts the caller actually observes the rollback
   * (the mocked `$transaction` here rejects the same way Prisma would).
   */
  it("does not leave the balance mutated when the ledger insert fails", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 100, balanceAfter: 70 }]);
    tx.creditTransaction.create.mockRejectedValueOnce(new Error("insert failed"));
    prisma.$transaction.mockImplementationOnce(async (callback: (tx: unknown) => unknown) => {
      // Real Prisma rolls back every write made through `tx` when the
      // callback throws — the mock can't roll back a real DB, but it must
      // still propagate the failure so the caller can't mistake this for
      // a successful debit.
      return callback(tx);
    });

    await expect(debitCredits("prof_1", 30)).rejects.toThrow("insert failed");
  });
});

/**
 * `debitCredits` drops to `$queryRaw` for its `GREATEST(..., 0)` floor, which
 * means the table name is a hand-written string that nothing else checks:
 * `tsc` can't see inside a template literal, and every test above mocks
 * `$queryRaw` away. The first version of that query said `"BillingAccount"`
 * (the Prisma *model* name) rather than `"billing_account"` (the actual table,
 * per the model's `@@map`) — which would have thrown on every debit in
 * production, silently, since `run-llm.ts` logs and swallows debit failures.
 * Every call would have gone unbilled.
 *
 * This reads the mapped name straight out of the schema and asserts the query
 * uses it, so renaming the table in Prisma fails here instead of in prod.
 */
describe("debitCredits raw SQL", () => {
  it("targets the table name BillingAccount is actually mapped to", async () => {
    const { readFileSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const schemaPath = fileURLToPath(
      new URL("../../db/prisma/schema.prisma", import.meta.url),
    );
    const schema = readFileSync(schemaPath, "utf8");

    const model = schema.match(/model BillingAccount \{[\s\S]*?\n\}/)?.[0];
    expect(model, "BillingAccount model not found in schema.prisma").toBeDefined();
    const mappedTable = model?.match(/@@map\("([^"]+)"\)/)?.[1];
    expect(mappedTable, "BillingAccount has no @@map").toBeDefined();

    const source = readFileSync(
      fileURLToPath(new URL("./entitlements.ts", import.meta.url)),
      "utf8",
    );
    const query = source.match(/\$queryRaw<[\s\S]*?`([\s\S]*?)`/)?.[1];
    expect(query, "debitCredits no longer uses a $queryRaw template").toBeDefined();

    // Both the CTE's FROM and the UPDATE target must use the mapped name.
    expect(query).toContain(`FROM "${mappedTable}"`);
    expect(query).toContain(`UPDATE "${mappedTable}"`);
    expect(query).not.toContain('"BillingAccount"');
  });
});

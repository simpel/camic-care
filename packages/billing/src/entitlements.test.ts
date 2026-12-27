import { beforeEach, describe, expect, it, vi } from "vitest";
import { CREDIT_COST_MICRO_USD, CREDIT_SUBUNITS, MIN_CHARGE_MILLICREDITS } from "./plans";

// `debitCredits`/`settleHold`/`releaseHold` run their raw balance updates
// and `CreditTransaction` inserts inside `prisma.$transaction`, so the
// mock's `tx` (passed into the callback) needs its own
// `$queryRaw`/`creditTransaction.create`/`billingAccount.*` — tests below
// read `tx.*` since that's what the code under test actually calls through.
const tx = {
  $queryRaw: vi.fn(),
  creditTransaction: { create: vi.fn() },
  creditHold: { create: vi.fn(), findUnique: vi.fn(), delete: vi.fn() },
  billingAccount: { update: vi.fn(), updateMany: vi.fn() },
};

const prisma = {
  user: { findUnique: vi.fn() },
  subscription: { findUnique: vi.fn() },
  billingAccount: { findUnique: vi.fn(), updateMany: vi.fn() },
  creditHold: { findMany: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(tx)),
};

vi.mock("@repo/db", () => ({ prisma, Prisma: {} }));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));

const {
  getEntitlements,
  assertLlmAllowed,
  milliCreditsForCostMicroUsd,
  debitCredits,
  reserveCredits,
  settleHold,
  releaseHold,
  sweepStaleHolds,
} = await import("./entitlements");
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
    prisma.billingAccount.findUnique.mockResolvedValue({
      subscriptionMilliBalance: 100 * CREDIT_SUBUNITS,
      topupMilliBalance: 0,
    });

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
    prisma.billingAccount.findUnique.mockResolvedValue({ subscriptionMilliBalance: 0, topupMilliBalance: 0 });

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
    prisma.billingAccount.findUnique.mockResolvedValue({
      subscriptionMilliBalance: 40 * CREDIT_SUBUNITS,
      topupMilliBalance: 0,
    });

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

  /**
   * Regression test for the display boundary: `Entitlements.creditsBalance`
   * must always be whole credits, floored down from the raw millicredit
   * balance — a sub-credit remainder (which no call could ever spend, since
   * `MIN_CHARGE_MILLICREDITS` is a full credit) must never round up into a
   * credit that isn't really usable. This is the one conversion every
   * display surface (`/account/billing`, `/admin/users/[userId]`, the usage
   * alert email) depends on to show credits rather than millicredits.
   */
  it("floors a sub-credit millicredit remainder down, never up, when displaying whole credits", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    // 12 999 millicredits: 12 whole credits plus a 999-millicredit remainder
    // that no call could ever spend (MIN_CHARGE_MILLICREDITS = 1000).
    prisma.billingAccount.findUnique.mockResolvedValue({ subscriptionMilliBalance: 12_999, topupMilliBalance: 0 });

    const result = await getEntitlements("user_1");

    expect(result.creditsBalance).toBe(12);
    expect(result.canUseLlm).toBe(true);
  });

  /**
   * "Available" is always the SUM of both buckets — a subscription balance
   * of zero must not block access when a top-up is still sitting there
   * unused, which is the entire point of the two-bucket split (see
   * `BillingAccount`'s schema doc comment).
   */
  it("sums subscription and topup balances into a single available total", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({
      subscriptionMilliBalance: 0,
      topupMilliBalance: 100 * CREDIT_SUBUNITS,
    });

    const result = await getEntitlements("user_1");

    expect(result.creditsBalance).toBe(100);
    expect(result.subscriptionCreditsBalance).toBe(0);
    expect(result.topupCreditsBalance).toBe(100);
    expect(result.canUseLlm).toBe(true);
  });

  /**
   * Regression test for the overdraft fix: `reserveCredits` can leave the
   * raw millicredit balance negative (the call that empties an account is
   * let through rather than refused — see that function's doc comment).
   * Every user-facing display must floor that at zero rather than showing a
   * negative credit count, while `canUseLlm` still reads the real negative
   * number so the next call stays blocked.
   */
  it("clamps a negative raw balance to zero for display, while still blocking further use", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      status: "active",
      currentPeriodStart: new Date("2026-07-01T00:00:00Z"),
      currentPeriodEnd: new Date("2026-08-01T00:00:00Z"),
    });
    prisma.billingAccount.findUnique.mockResolvedValue({
      subscriptionMilliBalance: 0,
      topupMilliBalance: -4_000,
    });

    const result = await getEntitlements("user_1");

    expect(result.creditsBalance).toBe(0);
    expect(result.subscriptionCreditsBalance).toBe(0);
    expect(result.topupCreditsBalance).toBe(0);
    expect(result.canUseLlm).toBe(false);
    expect(result.limitReason).toBe("no_credits");
  });
});

describe("milliCreditsForCostMicroUsd", () => {
  /**
   * Regression test for the Phase 3 acceptance criterion: a call costing
   * <= 1 credit must debit exactly what it debited before this change. The
   * floor (`MIN_CHARGE_MILLICREDITS`) is defined so it lands exactly on the
   * old whole-credit `ceil()` result at and below the one-credit boundary —
   * this asserts that equivalence directly rather than trusting the math in
   * a comment.
   */
  it("charges exactly one credit's worth of millicredits for any call costing <= 1 credit, same as before Phase 3", () => {
    expect(milliCreditsForCostMicroUsd(1)).toBe(MIN_CHARGE_MILLICREDITS);
    expect(milliCreditsForCostMicroUsd(CREDIT_COST_MICRO_USD)).toBe(MIN_CHARGE_MILLICREDITS);
    expect(milliCreditsForCostMicroUsd(CREDIT_COST_MICRO_USD - 1)).toBe(MIN_CHARGE_MILLICREDITS);
  });

  /**
   * Regression test for the `cost === 0` carve-out — deliberately checked
   * *before* the floor. A zero-cost row means metering failed to read usage,
   * not that the call was free; billing a floor credit for our own
   * instrumentation gap would turn a metering outage into apparent revenue.
   */
  it("charges nothing for a zero-cost call, even though the floor would otherwise apply", () => {
    expect(milliCreditsForCostMicroUsd(0)).toBe(0);
  });

  /**
   * Regression test for the point of Phase 3: a call costing well over one
   * credit must be charged proportionally to its real cost, not rounded up
   * to the next whole credit the way the old `ceil()` did. Cost here is
   * chosen to be > 1 credit but not a clean multiple of it, so a
   * whole-credit `ceil` (2 credits = 2000 millicredits) is clearly
   * distinguishable from the proportional millicredit charge.
   */
  it("charges proportionally for a call costing well over one credit, instead of rounding up to a whole credit", () => {
    const costMicroUsd = CREDIT_COST_MICRO_USD + 1; // just over one credit
    const microUsdPerMilliCredit = CREDIT_COST_MICRO_USD / CREDIT_SUBUNITS;
    const expected = Math.ceil(costMicroUsd / microUsdPerMilliCredit);

    const charged = milliCreditsForCostMicroUsd(costMicroUsd);

    expect(charged).toBe(expected);
    expect(charged).toBeGreaterThan(CREDIT_SUBUNITS); // more than 1 credit's worth
    expect(charged).toBeLessThan(2 * CREDIT_SUBUNITS); // but less than the old ceil-to-2-credits charge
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
        milliAmount: -30,
        milliBalanceAfter: 70,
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
        milliAmount: -3,
        milliBalanceAfter: 0,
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
 * Phase 5: `reserveCredits` is the reserve->call->settle gate's entry point
 * (docs/plans/credit-metering-hardening.md, D4). Its gate is `balance > 0` —
 * the same threshold `canUseLlm` uses — not `balance >= estimate`: a
 * positive balance that's short of the estimate still reserves the full
 * estimate and lets the call run, which can leave the balance negative. Only
 * a balance already at or below zero refuses the reservation. See
 * `reserveCredits`'s doc comment in `entitlements.ts` for why.
 */
describe("reserveCredits", () => {
  it("holds the estimate and returns a hold id when the balance can cover it", async () => {
    tx.$queryRaw.mockResolvedValue([
      { fromSubscriptionMilli: 10, fromTopupMilli: 0, balanceBefore: 100, balanceAfter: 90 },
    ]);
    tx.creditHold.create.mockResolvedValue({ id: "hold_1" });

    await expect(reserveCredits("prof_1", "chat", 10)).resolves.toBe("hold_1");

    expect(tx.creditHold.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        feature: "chat",
        milliCredits: 10,
        fromSubscriptionMilli: 10,
        fromTopupMilli: 0,
      },
    });
  });

  /**
   * Regression test for the whole point of the two-bucket split: a
   * reservation that exhausts the subscription bucket must fall into topup
   * rather than fail, and the *exact* split has to be recorded on the hold
   * (not just applied to the balance and forgotten) so a later settle/
   * release can refund into the same buckets — see `settleHold`'s doc
   * comment. Subscription has 4, estimate is 10, so 6 must come from topup.
   */
  it("records the exact subscription/topup split on the hold when a reservation straddles both buckets", async () => {
    tx.$queryRaw.mockResolvedValue([
      { fromSubscriptionMilli: 4, fromTopupMilli: 6, balanceBefore: 50, balanceAfter: 40 },
    ]);
    tx.creditHold.create.mockResolvedValue({ id: "hold_2" });

    await reserveCredits("prof_1", "chat", 10);

    expect(tx.creditHold.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        feature: "chat",
        milliCredits: 10,
        fromSubscriptionMilli: 4,
        fromTopupMilli: 6,
      },
    });
  });

  /**
   * Regression test for the overdraft fix: a positive balance that's short
   * of the estimate must still reserve the *full* estimate and let the call
   * run — refusing it here is what produced the original bug, an account
   * showing a small positive balance everywhere in the UI ("you have
   * credits") that then got silently refused on the one call that mattered.
   * Balance is 3 (all topup), estimate is 50: the reservation still draws
   * the full 50 from topup, driving it to -47.
   */
  it("reserves the full estimate even when the balance can't cover it, driving the balance negative", async () => {
    tx.$queryRaw.mockResolvedValue([
      { fromSubscriptionMilli: 0, fromTopupMilli: 50, balanceBefore: 3, balanceAfter: -47 },
    ]);
    tx.creditHold.create.mockResolvedValue({ id: "hold_3" });

    await expect(reserveCredits("prof_1", "chat", 50)).resolves.toBe("hold_3");

    expect(tx.creditHold.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        feature: "chat",
        milliCredits: 50,
        fromSubscriptionMilli: 0,
        fromTopupMilli: 50,
      },
    });
  });

  /**
   * The gate that still refuses a call: once the balance itself is at or
   * below zero, `balance > 0` in the SQL's `WHERE` matches zero rows, same
   * shape as the old "no BillingAccount row" case below.
   */
  it("refuses to reserve when the balance is already at or below zero, and creates no hold", async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await expect(reserveCredits("prof_1", "chat", 50)).rejects.toBeInstanceOf(UsageLimitError);
    expect(tx.creditHold.create).not.toHaveBeenCalled();
  });

  it("refuses to reserve when the profile has no BillingAccount row at all", async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await expect(reserveCredits("prof_1", "chat", 1)).rejects.toBeInstanceOf(UsageLimitError);
  });
});

describe("settleHold", () => {
  /**
   * The overshoot case, fully subscription-sourced: the estimate held more
   * than the call actually cost. Settling must refund the difference and
   * write a ledger row for the *actual* cost, not the estimate.
   */
  it("refunds the difference into the subscription bucket when the whole hold came from it", async () => {
    tx.creditHold.findUnique.mockResolvedValue({
      id: "hold_1",
      profileId: "prof_1",
      milliCredits: 10,
      fromSubscriptionMilli: 10,
      fromTopupMilli: 0,
    });
    // adjustment = 10 - 4 = +6 (refund), entirely subscription-sourced.
    tx.billingAccount.update.mockResolvedValue({ subscriptionMilliBalance: 96, topupMilliBalance: 0 });

    await settleHold("hold_1", 4);

    expect(tx.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: {
        subscriptionMilliBalance: { increment: 6 },
        topupMilliBalance: { increment: 0 },
      },
    });
    expect(tx.creditTransaction.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        type: "debit",
        milliAmount: -4,
        milliBalanceAfter: 96,
        note: null,
      },
    });
    expect(tx.creditHold.delete).toHaveBeenCalledWith({ where: { id: "hold_1" } });
  });

  /**
   * The core persistence guarantee this whole split exists for: a partial
   * refund must fill the topup bucket back up FIRST, not the (ephemeral,
   * reset-every-renewal) subscription bucket — otherwise a refunded top-up
   * credit would silently evaporate at the next renewal instead of carrying
   * over. Hold drew 2 from subscription and 8 from topup (estimate 10);
   * actual cost 5 means a refund of 5, which must land entirely in topup
   * (5 <= the 8 topup contributed) with nothing spilling into subscription.
   */
  it("refunds into topup first, protecting it from being wiped out at the next renewal", async () => {
    tx.creditHold.findUnique.mockResolvedValue({
      id: "hold_1",
      profileId: "prof_1",
      milliCredits: 10,
      fromSubscriptionMilli: 2,
      fromTopupMilli: 8,
    });
    tx.billingAccount.update.mockResolvedValue({ subscriptionMilliBalance: 0, topupMilliBalance: 5 });

    await settleHold("hold_1", 5);

    expect(tx.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: {
        subscriptionMilliBalance: { increment: 0 },
        topupMilliBalance: { increment: 5 },
      },
    });
  });

  /**
   * A refund larger than what topup contributed must fill topup back up to
   * exactly what this hold took from it, then spill the remainder into
   * subscription — never more than the hold's own `fromTopupMilli` cap, and
   * never less (a refund short-changing topup would be the same evaporation
   * bug as above, just partial). Hold drew 6 from subscription and 4 from
   * topup; actual cost 2 means a refund of 8, which must be 4 to topup
   * (its cap) and the remaining 4 to subscription.
   */
  it("spills a refund exceeding the topup contribution into subscription, capped at what topup actually gave", async () => {
    tx.creditHold.findUnique.mockResolvedValue({
      id: "hold_1",
      profileId: "prof_1",
      milliCredits: 10,
      fromSubscriptionMilli: 6,
      fromTopupMilli: 4,
    });
    tx.billingAccount.update.mockResolvedValue({ subscriptionMilliBalance: 4, topupMilliBalance: 4 });

    await settleHold("hold_1", 2);

    expect(tx.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: {
        subscriptionMilliBalance: { increment: 4 },
        topupMilliBalance: { increment: 4 },
      },
    });
  });

  /**
   * The undershoot case: the call cost more than the estimate held. Settling
   * must collect the extra from the balance (floored at zero, subscription
   * bucket first, same as `debitCredits`), not just accept the shortfall
   * silently. This is a fresh debit decision, not an unwind of the hold's
   * own split, so it's deliberately NOT drawn preferentially from wherever
   * the original estimate came from — see `settleHold`'s doc comment.
   */
  it("tops up the difference when the actual cost exceeds the held estimate", async () => {
    tx.creditHold.findUnique.mockResolvedValue({
      id: "hold_1",
      profileId: "prof_1",
      milliCredits: 5,
      fromSubscriptionMilli: 5,
      fromTopupMilli: 0,
    });
    // adjustment = 5 - 12 = -7 (top-up); balance can cover it.
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 90, balanceAfter: 83 }]);

    await settleHold("hold_1", 12);

    expect(tx.creditTransaction.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        type: "debit",
        milliAmount: -12,
        milliBalanceAfter: 83,
        note: null,
      },
    });
    // The extra draw goes through the locked, subscription-first debit path
    // (debitLocked), not the plain-increment refund path.
    expect(tx.billingAccount.update).not.toHaveBeenCalled();
  });

  /**
   * Regression test for the overdraft fix: the extra-draw branch used to
   * clamp at zero and log a shortfall when the balance couldn't cover the
   * real cost. It no longer does — `reserveCredits` already let this call
   * run on a balance it knew might be insufficient, so settling it has to
   * collect the *whole* difference, even past zero, or the ledger would
   * understate what the call actually cost.
   */
  it("collects the full extra draw uncapped, driving the balance negative, when the balance can't cover the actual cost", async () => {
    tx.creditHold.findUnique.mockResolvedValue({
      id: "hold_1",
      profileId: "prof_1",
      milliCredits: 5,
      fromSubscriptionMilli: 5,
      fromTopupMilli: 0,
    });
    // Wanted balanceBefore(2) + adjustment(-7) = -5, uncapped.
    tx.$queryRaw.mockResolvedValue([{ balanceBefore: 2, balanceAfter: -5 }]);

    await settleHold("hold_1", 12);

    // actualDebit = hold.milliCredits(5) + balanceBefore(2) - balanceAfter(-5) = 12 — the full actual cost, no shortfall.
    expect(tx.creditTransaction.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        type: "debit",
        milliAmount: -12,
        milliBalanceAfter: -5,
        note: null,
      },
    });
  });

  it("is a no-op when the hold no longer exists (already settled or swept)", async () => {
    tx.creditHold.findUnique.mockResolvedValue(null);

    await expect(settleHold("hold_1", 4)).resolves.toBeUndefined();

    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.billingAccount.update).not.toHaveBeenCalled();
    expect(tx.creditTransaction.create).not.toHaveBeenCalled();
  });
});

/**
 * Regression tests for the release path: releasing must return the full
 * held amount — into the exact buckets it was drawn from — and, unlike a
 * settle, must never write a ledger row: nothing was spent, so a ledger
 * entry here would claim a call happened when it didn't.
 */
describe("releaseHold", () => {
  it("returns the full held amount to each bucket it was drawn from and deletes the hold, with no ledger row", async () => {
    tx.creditHold.findUnique.mockResolvedValue({
      id: "hold_1",
      profileId: "prof_1",
      fromSubscriptionMilli: 5,
      fromTopupMilli: 3,
    });

    await releaseHold("hold_1");

    expect(tx.billingAccount.updateMany).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: {
        subscriptionMilliBalance: { increment: 5 },
        topupMilliBalance: { increment: 3 },
      },
    });
    expect(tx.creditHold.delete).toHaveBeenCalledWith({ where: { id: "hold_1" } });
    expect(tx.creditTransaction.create).not.toHaveBeenCalled();
  });

  it("is a no-op when the hold no longer exists", async () => {
    tx.creditHold.findUnique.mockResolvedValue(null);

    await expect(releaseHold("hold_1")).resolves.toBeUndefined();

    expect(tx.billingAccount.updateMany).not.toHaveBeenCalled();
  });
});

/**
 * The sweeper is what makes a hold safe to take in the first place: a
 * process that dies mid-call (crash, deploy, timeout) must not strand a
 * hold against the user's balance forever. Regression test for exactly
 * that — a swept hold must restore the balance the same way a manual
 * `releaseHold` would.
 */
describe("sweepStaleHolds", () => {
  it("releases every hold older than the cutoff and restores their balances", async () => {
    prisma.creditHold.findMany.mockResolvedValue([{ id: "hold_1" }, { id: "hold_2" }]);
    tx.creditHold.findUnique
      .mockResolvedValueOnce({ id: "hold_1", profileId: "prof_1", fromSubscriptionMilli: 3, fromTopupMilli: 0 })
      .mockResolvedValueOnce({ id: "hold_2", profileId: "prof_2", fromSubscriptionMilli: 0, fromTopupMilli: 5 });

    const released = await sweepStaleHolds(15);

    expect(released).toBe(2);
    expect(prisma.creditHold.findMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: expect.any(Date) } },
      select: { id: true },
    });
    expect(tx.billingAccount.updateMany).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: {
        subscriptionMilliBalance: { increment: 3 },
        topupMilliBalance: { increment: 0 },
      },
    });
    expect(tx.billingAccount.updateMany).toHaveBeenCalledWith({
      where: { profileId: "prof_2" },
      data: {
        subscriptionMilliBalance: { increment: 0 },
        topupMilliBalance: { increment: 5 },
      },
    });
  });

  it("logs and skips a hold that fails to release instead of losing the rest of the sweep", async () => {
    prisma.creditHold.findMany.mockResolvedValue([{ id: "hold_1" }, { id: "hold_2" }]);
    // The failing transaction throws before its callback (and therefore
    // `tx.creditHold.findUnique`) ever runs, so the resolved value below only
    // needs to cover whichever hold actually makes it through — matched by
    // id rather than call order, since it's `hold_2` that gets there.
    tx.creditHold.findUnique.mockImplementation(({ where: { id } }: { where: { id: string } }) =>
      Promise.resolve(
        id === "hold_1"
          ? { id, profileId: "prof_1", fromSubscriptionMilli: 3, fromTopupMilli: 0 }
          : { id, profileId: "prof_2", fromSubscriptionMilli: 5, fromTopupMilli: 0 },
      ),
    );
    prisma.$transaction
      .mockImplementationOnce(async () => {
        throw new Error("db blip");
      })
      .mockImplementationOnce(async (callback: (tx: unknown) => unknown) => callback(tx));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const released = await sweepStaleHolds(15);

    expect(released).toBe(1);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("failed to release hold hold_1"),
      expect.any(Error),
    );
    error.mockRestore();
  });
});

/**
 * Ledger reconciliation across a full reserve -> settle cycle: after
 * `reserveCredits` (no ledger row) and `settleHold` (one debit row for the
 * actual cost), the balance the account ends up at must equal the sum of
 * every `CreditTransaction.milliAmount` for the profile — the same guarantee
 * `debitCredits`'s ledger tests assert for the plain post-hoc path.
 */
describe("ledger reconciliation across reserve/settle", () => {
  it("the settle row's balanceAfter matches what the actual debit moved the balance to", async () => {
    tx.creditHold.findUnique.mockResolvedValue({
      id: "hold_1",
      profileId: "prof_1",
      milliCredits: 10,
      fromSubscriptionMilli: 10,
      fromTopupMilli: 0,
    });
    // Starting balance 100, reserve(10) already applied -> post-reserve 90.
    // Actual cost 7 -> adjustment = 10 - 7 = +3 refund -> balance ends at 93.
    tx.billingAccount.update.mockResolvedValue({ subscriptionMilliBalance: 93, topupMilliBalance: 0 });

    await settleHold("hold_1", 7);

    const call = tx.creditTransaction.create.mock.calls[0];
    expect(call).toBeDefined();
    const { data } = call![0];
    // balanceAfter(93) - (-amount, i.e. the actual debit taken from the
    // pre-reserve balance of 100) reconciles: 100 + amount === balanceAfter.
    expect(100 + data.milliAmount).toBe(data.milliBalanceAfter);
  });
});

/**
 * `debitCredits`/`debitLocked` and `reserveCredits` drop to `$queryRaw` for
 * `LEAST`/`GREATEST`-style floor-and-split arithmetic, which means the table
 * and column names are hand-written strings that nothing else checks: `tsc`
 * can't see inside a template literal, and every test above mocks
 * `$queryRaw` away. The first version of `debitCredits`'s query said
 * `"BillingAccount"` (the Prisma *model* name) rather than `"billing_account"`
 * (the actual table, per the model's `@@map`) — which would have thrown on
 * every debit in production, silently, since `run-llm.ts` logs and swallows
 * debit failures. Every call would have gone unbilled.
 *
 * This reads the mapped name straight out of the schema and asserts *every*
 * `$queryRaw` template in the file uses it, so renaming the table in Prisma
 * fails here instead of in prod, for any raw SQL written against it — not
 * just the first one in the file. Also guards the two-bucket split (Phase 6,
 * top-up carryover): raw SQL doesn't go through the Prisma client, so a
 * stale reference to the old combined `creditMilliBalance` column in a
 * template literal wouldn't be caught by `tsc` either.
 */
describe("raw SQL table names", () => {
  it("every $queryRaw in entitlements.ts targets the table BillingAccount is actually mapped to, using its current columns", async () => {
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
    const queries = [...source.matchAll(/\$queryRaw<[\s\S]*?`([\s\S]*?)`/g)].map((m) => m[1]);
    expect(queries.length, "no $queryRaw templates found in entitlements.ts").toBeGreaterThan(0);

    for (const query of queries) {
      // Every query touching BillingAccount must use the mapped table name
      // somewhere — either the CTE's FROM or the UPDATE target.
      expect(query).toMatch(new RegExp(`(FROM|UPDATE) "${mappedTable}"`));
      expect(query).not.toContain('"BillingAccount"');
      // And the two current millicredit columns, not the old combined one.
      expect(query).toMatch(/"subscriptionMilliBalance"|"subBefore"/);
      expect(query).not.toContain('"creditMilliBalance"');
      expect(query).not.toContain('"creditsBalance"');
    }
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { CREDIT_SUBUNITS } from "./plans";

// Both `grantCreditPackPurchase` and `grantAdminAdjustment` do their writes
// inside `prisma.$transaction`, so the mock's `tx` (handed to the callback)
// needs its own `$queryRaw`/`creditTransaction.create`/`creditPackPurchase
// .create` — tests below read `tx.*` since that's what the code under test
// actually calls through, same pattern as entitlements.test.ts/sync.test.ts.
const tx = {
  $queryRaw: vi.fn(),
  creditTransaction: { create: vi.fn() },
  creditPackPurchase: { create: vi.fn() },
};

const prisma = {
  $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(tx)),
  // Both Checkout-Session grant paths check that the buyer actually has a
  // `BillingAccount` row before attempting the (raw-SQL) balance write.
  billingAccount: { findUnique: vi.fn() },
};

vi.mock("@repo/db", () => ({ prisma, Prisma: {} }));

const ensureBillingAccountFromCheckoutSession = vi.fn();
const resolveCheckoutProfileId = vi.fn();
vi.mock("./sync", () => ({
  ensureBillingAccountFromCheckoutSession,
  resolveCheckoutProfileId,
}));

const checkoutSessionsRetrieve = vi.fn();
vi.mock("./stripe", () => ({
  getStripe: () => ({ checkout: { sessions: { retrieve: checkoutSessionsRetrieve } } }),
}));

const { grantCreditPackPurchase, grantAdminAdjustment, handleTopUpCheckoutSessionCompleted, reconcileTopUpCheckoutSession } =
  await import("./topup");

/** A Stripe P2002 unique-constraint-violation lookalike — `grantCreditPackPurchase`
 * only inspects `.code`, not the real Prisma error class, so a plain object
 * is enough to exercise the race-loser branch. */
function uniqueViolation(): Error & { code: string } {
  const err = new Error("Unique constraint failed") as Error & { code: string };
  err.code = "P2002";
  return err;
}

function paidTopUpSession(overrides: Record<string, unknown> = {}): Stripe.Checkout.Session {
  return {
    id: "cs_topup_1",
    object: "checkout.session",
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    amount_total: 100,
    currency: "usd",
    metadata: { profileId: "prof_1", creditPackId: "pack_50", credits: "50" },
    ...overrides,
  } as unknown as Stripe.Checkout.Session;
}

beforeEach(() => {
  vi.clearAllMocks();
  tx.creditPackPurchase.create.mockResolvedValue({});
  prisma.billingAccount.findUnique.mockResolvedValue({ profileId: "prof_1" });
  resolveCheckoutProfileId.mockImplementation((session: Stripe.Checkout.Session) => ({
    profileId: (session.metadata as Record<string, string> | undefined)?.profileId ?? null,
    returnPath: "/account/billing",
  }));
});

describe("grantCreditPackPurchase", () => {
  const params = {
    profileId: "prof_1",
    stripeCheckoutSessionId: "cs_topup_1",
    creditPackId: "pack_50",
    milliCredits: 50 * CREDIT_SUBUNITS,
    amountCents: 100,
    currency: "usd",
  };

  it("claims the session, credits the balance, and writes a topup ledger row", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceAfter: 150_000 }]);

    const outcome = await grantCreditPackPurchase(params);

    expect(outcome).toBe("granted");
    expect(tx.creditPackPurchase.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        stripeCheckoutSessionId: "cs_topup_1",
        creditPackId: "pack_50",
        milliCredits: 50_000,
        amountCents: 100,
        currency: "usd",
      },
    });
    expect(tx.creditTransaction.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        type: "topup",
        milliAmount: 50_000,
        milliBalanceAfter: 150_000,
        note: "stripe:cs_topup_1",
      },
    });
  });

  it("treats a lost race (duplicate stripeCheckoutSessionId) as already_granted, never touching the balance", async () => {
    tx.creditPackPurchase.create.mockRejectedValue(uniqueViolation());

    const outcome = await grantCreditPackPurchase(params);

    expect(outcome).toBe("already_granted");
    // The claim insert runs FIRST inside the transaction — a rejected claim
    // must roll back before the balance write is ever attempted, which is
    // the whole point of ordering it that way.
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.creditTransaction.create).not.toHaveBeenCalled();
  });

  it("rethrows a non-unique-violation error rather than swallowing it", async () => {
    tx.creditPackPurchase.create.mockRejectedValue(new Error("connection reset"));

    await expect(grantCreditPackPurchase(params)).rejects.toThrow("connection reset");
  });

  it("two concurrent grants for the same session net exactly one balance increment", async () => {
    // Simulates the real race: the DB's unique index lets exactly one
    // `create` succeed; the loser gets P2002. Model that here since the
    // mocked `$transaction` doesn't itself enforce uniqueness.
    tx.creditPackPurchase.create.mockResolvedValueOnce({}).mockRejectedValueOnce(uniqueViolation());
    tx.$queryRaw.mockResolvedValue([{ balanceAfter: 150_000 }]);

    const [first, second] = await Promise.all([grantCreditPackPurchase(params), grantCreditPackPurchase(params)]);

    expect([first, second].sort()).toEqual(["already_granted", "granted"]);
    expect(tx.creditTransaction.create).toHaveBeenCalledTimes(1);
  });
});

describe("grantAdminAdjustment", () => {
  it("writes an additive adjustment ledger row and returns the new balance", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceAfter: 250_000 }]);

    const result = await grantAdminAdjustment({
      profileId: "prof_1",
      milliCredits: 100_000,
      note: "admin:me@joelsanden.se: goodwill credit",
    });

    expect(result).toEqual({ milliBalanceAfter: 250_000 });
    expect(tx.creditTransaction.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_1",
        type: "adjustment",
        milliAmount: 100_000,
        milliBalanceAfter: 250_000,
        note: "admin:me@joelsanden.se: goodwill credit",
      },
    });
    // No purchase-claim row for the admin path — see the module doc comment.
    expect(tx.creditPackPurchase.create).not.toHaveBeenCalled();
  });

  it("allows a negative amount, to correct an over-grant", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceAfter: 50_000 }]);

    await grantAdminAdjustment({ profileId: "prof_1", milliCredits: -50_000, note: "admin:x: correction" });

    expect(tx.creditTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ milliAmount: -50_000 }) }),
    );
  });

  it("throws when the profile has no BillingAccount row to credit", async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await expect(
      grantAdminAdjustment({ profileId: "prof_missing", milliCredits: 10_000, note: "admin:x" }),
    ).rejects.toThrow(/no BillingAccount/);
  });
});

describe("handleTopUpCheckoutSessionCompleted", () => {
  it("grants credit for a paid session with resolvable metadata", async () => {
    tx.$queryRaw.mockResolvedValue([{ balanceAfter: 50_000 }]);

    const outcome = await handleTopUpCheckoutSessionCompleted(paidTopUpSession());

    expect(ensureBillingAccountFromCheckoutSession).toHaveBeenCalled();
    expect(outcome).toBe("granted");
  });

  it("returns not_ready without granting when the session hasn't been paid yet", async () => {
    const outcome = await handleTopUpCheckoutSessionCompleted(paidTopUpSession({ payment_status: "unpaid" }));

    expect(outcome).toBe("not_ready");
    expect(tx.creditPackPurchase.create).not.toHaveBeenCalled();
  });

  it("returns unattributable when the session metadata is missing profileId/creditPackId/credits", async () => {
    resolveCheckoutProfileId.mockReturnValue({ profileId: null, returnPath: "/account/billing" });

    const outcome = await handleTopUpCheckoutSessionCompleted(paidTopUpSession({ metadata: {} }));

    expect(outcome).toBe("unattributable");
    expect(tx.creditPackPurchase.create).not.toHaveBeenCalled();
  });

  it("reports no_billing_account instead of throwing out of raw SQL when the buyer has no BillingAccount", async () => {
    // The failure the whole top-up flow died on: a `mode: "payment"` session
    // arrived with `customer: null`, so
    // `ensureBillingAccountFromCheckoutSession` created nothing, and
    // `addMilliCreditsLocked`'s UPDATE matched no row and threw from inside
    // the raw query — a 500 on the webhook and a silent redirect on the
    // return page, with the customer charged and no credits granted.
    prisma.billingAccount.findUnique.mockResolvedValue(null);

    const outcome = await handleTopUpCheckoutSessionCompleted(paidTopUpSession());

    expect(outcome).toBe("no_billing_account");
    // No claim row either — a later retry, once the account exists, must
    // still be able to grant this session.
    expect(tx.creditPackPurchase.create).not.toHaveBeenCalled();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});

describe("reconcileTopUpCheckoutSession", () => {
  it("grants credit when the caller's own profile matches and the session is paid", async () => {
    checkoutSessionsRetrieve.mockResolvedValue(paidTopUpSession());
    tx.$queryRaw.mockResolvedValue([{ balanceAfter: 50_000 }]);

    const result = await reconcileTopUpCheckoutSession("cs_topup_1", "prof_1");

    expect(result.outcome).toBe("granted");
  });

  it("refuses to sync a session belonging to a different profile", async () => {
    checkoutSessionsRetrieve.mockResolvedValue(paidTopUpSession());

    const result = await reconcileTopUpCheckoutSession("cs_topup_1", "prof_someone_else");

    expect(result.outcome).toBe("mismatch");
    expect(tx.creditPackPurchase.create).not.toHaveBeenCalled();
  });

  it("reports not_ready for a session that isn't a completed, paid, payment-mode session", async () => {
    checkoutSessionsRetrieve.mockResolvedValue(paidTopUpSession({ status: "open", payment_status: "unpaid" }));

    const result = await reconcileTopUpCheckoutSession("cs_topup_1", "prof_1");

    expect(result.outcome).toBe("not_ready");
  });

  it("reports no_billing_account rather than throwing, so the return page can tell the buyer", async () => {
    checkoutSessionsRetrieve.mockResolvedValue(paidTopUpSession());
    prisma.billingAccount.findUnique.mockResolvedValue(null);

    const result = await reconcileTopUpCheckoutSession("cs_topup_1", "prof_1");

    expect(result.outcome).toBe("no_billing_account");
    expect(tx.creditPackPurchase.create).not.toHaveBeenCalled();
  });

  it("is safe to call twice for the same session (webhook + return-page race)", async () => {
    checkoutSessionsRetrieve.mockResolvedValue(paidTopUpSession());
    tx.creditPackPurchase.create.mockResolvedValueOnce({}).mockRejectedValueOnce(uniqueViolation());
    tx.$queryRaw.mockResolvedValue([{ balanceAfter: 50_000 }]);

    const [first, second] = await Promise.all([
      reconcileTopUpCheckoutSession("cs_topup_1", "prof_1"),
      reconcileTopUpCheckoutSession("cs_topup_1", "prof_1"),
    ]);

    expect([first.outcome, second.outcome].sort()).toEqual(["already_granted", "granted"]);
    expect(tx.creditTransaction.create).toHaveBeenCalledTimes(1);
  });
});

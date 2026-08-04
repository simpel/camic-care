import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { CREDIT_SUBUNITS } from "./plans";

const prisma = {
  subscription: { findUnique: vi.fn(), upsert: vi.fn() },
  billingAccount: { findUnique: vi.fn(), upsert: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn() },
  priceTier: { findUnique: vi.fn() },
  creditTransaction: { create: vi.fn() },
  $transaction: vi.fn(),
};
const subscriptionsRetrieve = vi.fn();
const checkoutSessionsRetrieve = vi.fn();

vi.mock("@repo/db", () => ({ prisma, Prisma: { PrismaClientKnownRequestError: class {} } }));
vi.mock("./stripe", () => ({
  getStripe: () => ({
    subscriptions: { retrieve: subscriptionsRetrieve },
    checkout: { sessions: { retrieve: checkoutSessionsRetrieve } },
  }),
}));

const {
  syncSubscriptionRecord,
  syncSubscriptionById,
  syncNewSubscriptionByIdWithInitialGrant,
  reconcileCheckoutSession,
  encodeClientReferenceId,
  handleCheckoutSessionCompleted,
  handleSubscriptionUpdated,
} = await import("./sync");

const JAN = Math.floor(Date.parse("2026-01-01T00:00:00Z") / 1000);
const JUN = Math.floor(Date.parse("2026-06-01T00:00:00Z") / 1000);
const JUL = Math.floor(Date.parse("2026-07-01T00:00:00Z") / 1000);

const TIER_200 = { id: "tier_200", stripePriceId: "price_200", credits: 200 };
const TIER_400 = { id: "tier_400", stripePriceId: "price_400", credits: 400 };

/** A Stripe subscription on the 200-credit tier. */
function stripeSubscription(overrides: Record<string, unknown> = {}): Stripe.Subscription {
  return {
    id: "sub_B",
    created: JUN,
    status: "active",
    cancel_at_period_end: false,
    customer: "cus_1",
    metadata: { profileId: "prof_1" },
    items: {
      data: [
        {
          price: { id: "price_200", recurring: { usage_type: "licensed" } },
          current_period_start: JUN,
          current_period_end: JUN + 2_592_000,
        },
      ],
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

/** Looks up TIER_200/TIER_400 by stripePriceId; anything else resolves null
 * (triggering the "no PriceTier" throw), matching how the real query behaves
 * for an unsynced price. */
function mockPriceTierLookup(): void {
  prisma.priceTier.findUnique.mockImplementation(({ where }: { where: { stripePriceId: string } }) => {
    if (where.stripePriceId === TIER_200.stripePriceId) return Promise.resolve(TIER_200);
    if (where.stripePriceId === TIER_400.stripePriceId) return Promise.resolve(TIER_400);
    return Promise.resolve(null);
  });
}

/** Runs the callback against the same `prisma`-shaped mock, mirroring how
 * `prisma.$transaction(async (tx) => ...)` hands the callback a client. */
function mockTransaction(): void {
  prisma.$transaction.mockImplementation(async (cb: (tx: typeof prisma) => unknown) => cb(prisma));
}

beforeEach(() => {
  vi.clearAllMocks();
  prisma.subscription.findUnique.mockResolvedValue(null);
  prisma.subscription.upsert.mockResolvedValue({});
  prisma.billingAccount.findUnique.mockResolvedValue(null);
  prisma.billingAccount.upsert.mockResolvedValue({});
  mockPriceTierLookup();
  mockTransaction();
});

describe("syncSubscriptionRecord", () => {
  it("writes the plan item's tier and period", async () => {
    await expect(syncSubscriptionRecord(stripeSubscription())).resolves.toBe("synced");

    expect(prisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { profileId: "prof_1" },
        update: expect.objectContaining({
          id: "sub_B",
          status: "active",
          tierId: "tier_200",
          stripeCreatedAt: new Date(JUN * 1000),
        }),
      }),
    );
  });

  it("falls back to the Stripe customer when metadata has no profileId", async () => {
    prisma.billingAccount.findUnique.mockResolvedValue({ profileId: "prof_legacy" });

    await expect(syncSubscriptionRecord(stripeSubscription({ metadata: {} }))).resolves.toBe(
      "synced",
    );

    expect(prisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: "prof_legacy" } }),
    );
  });

  it("reports an unattributable subscription instead of throwing", async () => {
    await expect(syncSubscriptionRecord(stripeSubscription({ metadata: {} }))).resolves.toBe(
      "unattributable",
    );
    expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  /**
   * The regression this exists for: re-fetching from the API protects against
   * a stale *payload*, but not a stale *subject*. With one row per profile, a
   * late or redelivered event for a cancelled subscription would overwrite the
   * newer one the customer had since bought — silently revoking paid access.
   */
  it("ignores an event for a subscription the profile has already replaced", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      stripeCreatedAt: new Date(JUN * 1000),
    });

    const stale = stripeSubscription({ id: "sub_A", created: JAN, status: "canceled" });
    await expect(syncSubscriptionRecord(stale)).resolves.toBe("superseded");

    expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it("still applies an event for the subscription currently on file", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      stripeCreatedAt: new Date(JUN * 1000),
    });

    const cancelled = stripeSubscription({ status: "canceled" });
    await expect(syncSubscriptionRecord(cancelled)).resolves.toBe("synced");

    expect(prisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ status: "canceled" }) }),
    );
  });

  it("applies a newer subscription over an older one", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_A",
      tierId: "tier_200",
      stripeCreatedAt: new Date(JAN * 1000),
    });

    await expect(syncSubscriptionRecord(stripeSubscription())).resolves.toBe("synced");
    expect(prisma.subscription.upsert).toHaveBeenCalled();
  });

  it("allows the write when the row predates stripeCreatedAt being recorded", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_A",
      tierId: "tier_200",
      stripeCreatedAt: null,
    });

    await expect(syncSubscriptionRecord(stripeSubscription())).resolves.toBe("synced");
    expect(prisma.subscription.upsert).toHaveBeenCalled();
  });

  it("throws instead of upserting when the price has no synced PriceTier", async () => {
    await expect(
      syncSubscriptionRecord(
        stripeSubscription({
          items: {
            data: [
              {
                price: { id: "price_unknown" },
                current_period_start: JUN,
                current_period_end: JUN + 2_592_000,
              },
            ],
          },
        }),
      ),
    ).rejects.toThrow(/No PriceTier/);
    expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it("never writes a CreditTransaction — this path has no credits side effect", async () => {
    await syncSubscriptionRecord(stripeSubscription());
    expect(prisma.creditTransaction.create).not.toHaveBeenCalled();
    expect(prisma.billingAccount.update).not.toHaveBeenCalled();
  });
});

describe("syncSubscriptionById", () => {
  it("re-fetches from Stripe rather than trusting a webhook payload", async () => {
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription());

    await expect(syncSubscriptionById("sub_B")).resolves.toBe("synced");
    expect(subscriptionsRetrieve).toHaveBeenCalledWith("sub_B");
  });

  /**
   * The regression this exists for: `customer.subscription.deleted` must
   * sync `status` without touching credits — access is already cut off by
   * the entitlements gate (status check), and zeroing here would create a
   * stale-zero-then-regrant race on resubscribe.
   */
  it("leaves creditMilliBalance untouched on cancellation", async () => {
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription({ status: "canceled" }));

    await expect(syncSubscriptionById("sub_B")).resolves.toBe("synced");

    expect(prisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ status: "canceled" }) }),
    );
    expect(prisma.billingAccount.update).not.toHaveBeenCalled();
    expect(prisma.creditTransaction.create).not.toHaveBeenCalled();
  });
});

describe("syncNewSubscriptionByIdWithInitialGrant", () => {
  /**
   * The regression this exists for: the webhook's `customer.subscription.
   * created` handler is the only defensive reconciliation for `free-tier.ts`'s
   * synchronous signup-time enrollment. If the signup path crashes after
   * `stripe.subscriptions.create()` succeeds but before its own local write,
   * this must still grant the initial credits on the eventual redelivery —
   * unlike the plain `syncSubscriptionById` (used for every other event in
   * that bucket), which has no credits side effect at all.
   */
  it("grants initial credits on first sync, like syncNewSubscriptionWithInitialGrant", async () => {
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription());
    prisma.billingAccount.findUniqueOrThrow.mockResolvedValue({ profileId: "prof_1", creditMilliBalance: 0 * CREDIT_SUBUNITS });
    prisma.billingAccount.update.mockResolvedValue({ profileId: "prof_1", creditMilliBalance: 200 * CREDIT_SUBUNITS });

    await expect(syncNewSubscriptionByIdWithInitialGrant("sub_B", "stripe:evt_1")).resolves.toBe(
      "synced",
    );

    expect(subscriptionsRetrieve).toHaveBeenCalledWith("sub_B");
    expect(prisma.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: { creditMilliBalance: 200 * CREDIT_SUBUNITS },
    });
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ profileId: "prof_1", type: "grant", milliAmount: 200 * CREDIT_SUBUNITS, milliBalanceAfter: 200 * CREDIT_SUBUNITS }),
    });
  });

  it("does not double-grant when the synchronous signup write already synced this subscription", async () => {
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription());
    // A row for this exact subscription id already on file (e.g. the
    // signup path's own synchronous write landed first) — `previous` comes
    // back non-null, so the grant must be skipped on this redelivery.
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      stripeCreatedAt: new Date(JUN * 1000),
    });

    await expect(syncNewSubscriptionByIdWithInitialGrant("sub_B", "stripe:evt_1")).resolves.toBe(
      "synced",
    );

    expect(prisma.billingAccount.update).not.toHaveBeenCalled();
    expect(prisma.creditTransaction.create).not.toHaveBeenCalled();
  });
});

describe("handleCheckoutSessionCompleted", () => {
  function checkoutSession(overrides: Record<string, unknown> = {}): Stripe.Checkout.Session {
    return {
      id: "cs_1",
      customer: "cus_1",
      metadata: { profileId: "prof_1" },
      client_reference_id: null,
      subscription: "sub_B",
      ...overrides,
    } as unknown as Stripe.Checkout.Session;
  }

  beforeEach(() => {
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription());
    prisma.billingAccount.findUniqueOrThrow.mockResolvedValue({ profileId: "prof_1", creditMilliBalance: 0 * CREDIT_SUBUNITS });
    prisma.billingAccount.update.mockResolvedValue({ profileId: "prof_1", creditMilliBalance: 200 * CREDIT_SUBUNITS });
  });

  it("grants the tier's full credits on signup", async () => {
    await expect(handleCheckoutSessionCompleted(checkoutSession())).resolves.toBe("synced");

    expect(prisma.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: { creditMilliBalance: 200 * CREDIT_SUBUNITS },
    });
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ profileId: "prof_1", type: "grant", milliAmount: 200 * CREDIT_SUBUNITS, milliBalanceAfter: 200 * CREDIT_SUBUNITS }),
    });
  });

  it("attributes via metadata.profileId, the real backend-stamped attribution", async () => {
    await handleCheckoutSessionCompleted(
      checkoutSession({ metadata: { profileId: "prof_1" }, client_reference_id: "prof_other" }),
    );

    // metadata.profileId wins — the BillingAccount is upserted under prof_1,
    // not the legacy client_reference_id's prof_other.
    expect(prisma.billingAccount.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: "prof_1" } }),
    );
  });

  it("falls back to the legacy client_reference_id when metadata has no profileId", async () => {
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription({ metadata: {} }));
    prisma.billingAccount.findUnique.mockResolvedValue({ profileId: "prof_legacy" });

    await handleCheckoutSessionCompleted(
      checkoutSession({ metadata: {}, client_reference_id: "prof_legacy" }),
    );

    expect(prisma.billingAccount.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: "prof_legacy" } }),
    );
  });
});

describe("handleSubscriptionUpdated", () => {
  beforeEach(() => {
    prisma.billingAccount.findUniqueOrThrow.mockResolvedValue({ profileId: "prof_1", creditMilliBalance: 50 * CREDIT_SUBUNITS });
    prisma.billingAccount.update.mockResolvedValue({ profileId: "prof_1", creditMilliBalance: 400 * CREDIT_SUBUNITS });
  });

  /**
   * The regression this exists for: an upgrade mid-cycle must grant the new
   * tier's credits immediately, not wait for the next renewal.
   */
  it("writes upgrade_grant when the tier changes without a period roll", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      currentPeriodStart: new Date(JUN * 1000),
    });
    subscriptionsRetrieve.mockResolvedValue(
      stripeSubscription({
        items: {
          data: [
            {
              price: { id: "price_400" },
              current_period_start: JUN, // unchanged
              current_period_end: JUN + 2_592_000,
            },
          ],
        },
      }),
    );

    await expect(handleSubscriptionUpdated("sub_B")).resolves.toBe("synced");

    expect(prisma.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: { creditMilliBalance: 400 * CREDIT_SUBUNITS },
    });
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "upgrade_grant", milliBalanceAfter: 400 * CREDIT_SUBUNITS }),
    });
  });

  /**
   * The regression this exists for: renewal must top up to the tier's full
   * credits even when the tier itself didn't change — "top-up, not
   * rollover" (Monthly renewal semantics).
   */
  it("writes renewal_topup when the period rolls without a tier change", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      currentPeriodStart: new Date(JUN * 1000),
    });
    prisma.billingAccount.update.mockResolvedValue({ profileId: "prof_1", creditMilliBalance: 200 * CREDIT_SUBUNITS });
    subscriptionsRetrieve.mockResolvedValue(
      stripeSubscription({
        items: {
          data: [
            {
              price: { id: "price_200" }, // unchanged
              current_period_start: JUL,
              current_period_end: JUL + 2_592_000,
            },
          ],
        },
      }),
    );

    await expect(handleSubscriptionUpdated("sub_B")).resolves.toBe("synced");

    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "renewal_topup", milliBalanceAfter: 200 * CREDIT_SUBUNITS }),
    });
  });

  /**
   * The regression this exists for: a downgrade activating at the same
   * moment as that cycle's renewal must still only set the balance once
   * (to the new, lower tier's credits) — not grant twice because two
   * conditions both fired.
   */
  it("writes a single renewal_topup, not a double grant, when tier and period both change", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_400",
      currentPeriodStart: new Date(JUN * 1000),
    });
    prisma.billingAccount.update.mockResolvedValue({ profileId: "prof_1", creditMilliBalance: 200 * CREDIT_SUBUNITS });
    subscriptionsRetrieve.mockResolvedValue(
      stripeSubscription({
        items: {
          data: [
            {
              price: { id: "price_200" }, // downgraded
              current_period_start: JUL, // and the period rolled
              current_period_end: JUL + 2_592_000,
            },
          ],
        },
      }),
    );

    await expect(handleSubscriptionUpdated("sub_B")).resolves.toBe("synced");

    expect(prisma.creditTransaction.create).toHaveBeenCalledTimes(1);
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "renewal_topup", milliBalanceAfter: 200 * CREDIT_SUBUNITS }),
    });
  });

  /**
   * The regression this exists for: this handler fires on every
   * `customer.subscription.updated` (reactivation, cancel_at_period_end
   * toggling, etc.), most of which change neither tier nor period — those
   * must be a no-op on credits, not an accidental re-grant.
   */
  it("writes no CreditTransaction when neither tier nor period changed", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      currentPeriodStart: new Date(JUN * 1000),
    });
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription({ cancel_at_period_end: true }));

    await expect(handleSubscriptionUpdated("sub_B")).resolves.toBe("synced");

    expect(prisma.creditTransaction.create).not.toHaveBeenCalled();
    expect(prisma.billingAccount.update).not.toHaveBeenCalled();
  });

  /**
   * The regression this exists for: the "set, not increment" credits rule is
   * supposed to be naturally idempotent, so a redelivered event (the same
   * subscription snapshot processed twice) must not double the grant. This
   * exercises that property directly against the sync function, independent
   * of the webhook route's StripeWebhookEvent dedupe — a second safety net,
   * not a substitute for it.
   */
  it("does not double-grant when the same renewal snapshot is processed twice", async () => {
    let onFile = { id: "sub_B", tierId: "tier_200", currentPeriodStart: new Date(JUN * 1000) };
    prisma.subscription.findUnique.mockImplementation(() => Promise.resolve(onFile));
    prisma.subscription.upsert.mockImplementation(async ({ update }: { update: typeof onFile }) => {
      onFile = { ...onFile, ...update };
      return onFile;
    });
    subscriptionsRetrieve.mockResolvedValue(
      stripeSubscription({
        items: {
          data: [
            {
              price: { id: "price_200" },
              current_period_start: JUL,
              current_period_end: JUL + 2_592_000,
            },
          ],
        },
      }),
    );

    await handleSubscriptionUpdated("sub_B");
    await handleSubscriptionUpdated("sub_B");

    expect(prisma.creditTransaction.create).toHaveBeenCalledTimes(1);
  });

  it("throws instead of upserting when the new price has no synced PriceTier", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      currentPeriodStart: new Date(JUN * 1000),
    });
    subscriptionsRetrieve.mockResolvedValue(
      stripeSubscription({
        items: {
          data: [
            {
              price: { id: "price_unknown" },
              current_period_start: JUN,
              current_period_end: JUN + 2_592_000,
            },
          ],
        },
      }),
    );

    await expect(handleSubscriptionUpdated("sub_B")).rejects.toThrow(/No PriceTier/);
    expect(prisma.creditTransaction.create).not.toHaveBeenCalled();
  });
});

describe("reconcileCheckoutSession", () => {
  it("syncs the subscription expanded off a completed session", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_1",
      status: "complete",
      client_reference_id: "prof_1",
      customer: "cus_1",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "synced",
    });
    expect(prisma.subscription.upsert).toHaveBeenCalled();
  });

  it("unpacks the return path encoded in client_reference_id", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_1",
      status: "complete",
      client_reference_id: encodeClientReferenceId("prof_1", "/sessions/some-slug"),
      customer: "cus_1",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "synced",
      returnPath: "/sessions/some-slug",
    });
  });

  it("falls back to /profile/billing for a malformed return path", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_1",
      status: "complete",
      client_reference_id: "prof_1__not-valid-base64url-path",
      customer: "cus_1",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "synced",
      returnPath: "/profile/billing",
    });
  });

  it("falls back to /profile/billing rather than following an off-site return path", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_1",
      status: "complete",
      client_reference_id: encodeClientReferenceId("prof_1", "https://evil.example/phish"),
      customer: "cus_1",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "synced",
      returnPath: "/profile/billing",
    });
  });

  /**
   * A first-contact checkout landing here (webhook not yet delivered) has no
   * prior backend-created Checkout Session to have already created the
   * BillingAccount row.
   */
  it("ensures the BillingAccount exists before syncing", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_1",
      status: "complete",
      client_reference_id: "prof_1",
      customer: "cus_1",
      subscription: stripeSubscription(),
    });

    await reconcileCheckoutSession("cs_1", "prof_1");

    expect(prisma.billingAccount.upsert).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      create: { profileId: "prof_1", stripeCustomerId: "cus_1" },
      update: { stripeCustomerId: "cus_1" },
    });
  });

  it("refuses a session belonging to a different profile", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      status: "complete",
      client_reference_id: "prof_other",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "mismatch",
    });
    expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it("reports not_ready for a session that hasn't completed", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      status: "open",
      client_reference_id: "prof_1",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "not_ready",
    });
  });

  it("reports not_ready when the subscription isn't expanded yet", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      status: "complete",
      client_reference_id: "prof_1",
      subscription: null,
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "not_ready",
    });
  });
});

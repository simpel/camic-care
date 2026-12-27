import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { CREDIT_SUBUNITS } from "./plans";

const prisma = {
  subscription: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() },
  billingAccount: { findUnique: vi.fn(), upsert: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn() },
  priceTier: { findUnique: vi.fn() },
  creditTransaction: { create: vi.fn() },
  creditHold: { aggregate: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
};

// `applyGrantForState` issues two `$queryRaw` reads — the subscription grant
// markers (FOR UPDATE) and the billing-account's pre-grant subscription
// balance (FOR UPDATE). The mock discriminates by SQL text and serves these
// mutable rows, which tests set instead of calling `mockResolvedValue` on
// the shared `$queryRaw` spy.
let markerRows: { grantedTierId: string | null; grantedPeriodStart: Date | null }[] = [];
let accountRows: { subscriptionMilliBalance: number }[] = [];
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
  prisma.subscription.update.mockResolvedValue({});
  // Defaults: never granted (both markers null → grant fires), zero prior
  // subscription balance, no outstanding holds. Tests override
  // `markerRows`/`accountRows` or the hold aggregate for specific
  // transitions.
  markerRows = [{ grantedTierId: null, grantedPeriodStart: null }];
  accountRows = [{ subscriptionMilliBalance: 0 }];
  prisma.$queryRaw.mockImplementation((strings: TemplateStringsArray) => {
    const sql = strings.join(" ");
    if (sql.includes("billing_account")) return Promise.resolve(accountRows);
    return Promise.resolve(markerRows);
  });
  // Only the subscription-sourced portion of outstanding holds feeds the
  // grant's netting — see applyGrantForState's doc comment.
  prisma.creditHold.aggregate.mockResolvedValue({ _sum: { fromSubscriptionMilli: 0 } });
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
  it("leaves both balances untouched on cancellation", async () => {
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
    prisma.billingAccount.update.mockResolvedValue({
      profileId: "prof_1",
      subscriptionMilliBalance: 200 * CREDIT_SUBUNITS,
      topupMilliBalance: 0,
    });

    await expect(syncNewSubscriptionByIdWithInitialGrant("sub_B", "stripe:evt_1")).resolves.toBe(
      "synced",
    );

    expect(subscriptionsRetrieve).toHaveBeenCalledWith("sub_B");
    expect(prisma.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: { subscriptionMilliBalance: 200 * CREDIT_SUBUNITS },
    });
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ profileId: "prof_1", type: "grant", milliAmount: 200 * CREDIT_SUBUNITS, milliBalanceAfter: 200 * CREDIT_SUBUNITS }),
    });
  });

  it("does not double-grant once this tier+period has already been granted", async () => {
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription());
    // The grant markers already match the subscription's current tier+period
    // (an earlier call, a redelivery, or a created/updated pair granted it) —
    // so `applyGrantForState` finds nothing to do.
    markerRows = [{ grantedTierId: "tier_200", grantedPeriodStart: new Date(JUN * 1000) }];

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
    prisma.billingAccount.update.mockResolvedValue({
      profileId: "prof_1",
      subscriptionMilliBalance: 200 * CREDIT_SUBUNITS,
      topupMilliBalance: 0,
    });
  });

  it("grants the tier's full credits on signup", async () => {
    await expect(handleCheckoutSessionCompleted(checkoutSession())).resolves.toBe("synced");

    expect(prisma.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: { subscriptionMilliBalance: 200 * CREDIT_SUBUNITS },
    });
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ profileId: "prof_1", type: "grant", milliAmount: 200 * CREDIT_SUBUNITS, milliBalanceAfter: 200 * CREDIT_SUBUNITS }),
    });
  });

  /**
   * The regression this exists for: a non-grant-aware event for the same
   * subscription id (`invoice.paid`, an ordinary `customer.subscription.*`
   * sync) can win the race to create/re-sync the `Subscription` row first.
   * That used to make a `previous`-vs-mirror diff come back "nothing new" on
   * the *first and only* grant-aware call too, silently skipping the grant
   * forever. The grant markers aren't touched by those events — still null
   * here — so the grant must still fire regardless of who wrote the mirror.
   */
  it("still grants credits even when another event already created this subscription's row first", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      stripeCreatedAt: new Date(JUN * 1000),
    });
    // Row exists, but its grant markers are still null — never granted.
    markerRows = [{ grantedTierId: null, grantedPeriodStart: null }];

    await expect(handleCheckoutSessionCompleted(checkoutSession())).resolves.toBe("synced");

    expect(prisma.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: { subscriptionMilliBalance: 200 * CREDIT_SUBUNITS },
    });
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ profileId: "prof_1", type: "grant" }),
    });
    // And the markers are stamped so a later event no-ops.
    expect(prisma.subscription.update).toHaveBeenCalledWith({
      where: { id: "sub_B" },
      data: { grantedTierId: "tier_200", grantedPeriodStart: expect.any(Date) },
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
    prisma.billingAccount.update.mockResolvedValue({
      profileId: "prof_1",
      subscriptionMilliBalance: 400 * CREDIT_SUBUNITS,
      topupMilliBalance: 0,
    });
  });

  /** Markers say credits were last granted for (tier_200, JUN) — the state
   * before the transition each test drives. */
  function markerGrantedTier200Jun(): void {
    markerRows = [{ grantedTierId: "tier_200", grantedPeriodStart: new Date(JUN * 1000) }];
  }

  /**
   * The regression this exists for: an upgrade mid-cycle must grant the new
   * tier's credits immediately, not wait for the next renewal.
   */
  it("writes upgrade_grant when the tier changes without a period roll", async () => {
    markerGrantedTier200Jun();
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
      data: { subscriptionMilliBalance: 400 * CREDIT_SUBUNITS },
    });
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "upgrade_grant", milliBalanceAfter: 400 * CREDIT_SUBUNITS }),
    });
    expect(prisma.subscription.update).toHaveBeenCalledWith({
      where: { id: "sub_B" },
      data: { grantedTierId: "tier_400", grantedPeriodStart: expect.any(Date) },
    });
  });

  /**
   * The regression this exists for: renewal must top up to the tier's full
   * credits even when the tier itself didn't change — "top-up, not
   * rollover" (Monthly renewal semantics).
   */
  it("writes renewal_topup when the period rolls without a tier change", async () => {
    markerGrantedTier200Jun();
    prisma.billingAccount.update.mockResolvedValue({
      profileId: "prof_1",
      subscriptionMilliBalance: 200 * CREDIT_SUBUNITS,
      topupMilliBalance: 0,
    });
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
   * The regression this exists for: a renewal/upgrade grant is a SET, and a
   * naive SET to the full tier amount would ignore credits already reserved
   * for an in-flight call (a `CreditHold`). That hold's later `settleHold`
   * refunds `estimate - actual` on top of the full balance — an over-credit.
   * The grant must seed the new balance NET of outstanding holds, so the
   * in-flight call nets to `target - actual`, not `target + estimate - actual`.
   */
  it("seeds the new balance net of outstanding holds so an in-flight call's settle doesn't over-credit", async () => {
    markerGrantedTier200Jun();
    // 30 credits reserved for a call still in flight when the renewal lands.
    prisma.creditHold.aggregate.mockResolvedValue({ _sum: { fromSubscriptionMilli: 30 * CREDIT_SUBUNITS } });
    subscriptionsRetrieve.mockResolvedValue(
      stripeSubscription({
        items: {
          data: [
            {
              price: { id: "price_200" }, // 200-credit tier, period rolled
              current_period_start: JUL,
              current_period_end: JUL + 2_592_000,
            },
          ],
        },
      }),
    );

    await expect(handleSubscriptionUpdated("sub_B")).resolves.toBe("synced");

    // 200 granted, minus the 30 still held = 170 seeded; the held call's
    // settle will add back its own (estimate - actual) from there.
    expect(prisma.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: { subscriptionMilliBalance: 170 * CREDIT_SUBUNITS },
    });
  });

  /**
   * The whole point of the two-bucket split (Phase 6, top-up carryover): a
   * hold drawing from `topupMilliBalance` has nothing to do with this
   * period's subscription grant, so it must NOT shrink the fresh
   * subscription target the way a subscription-sourced hold does above.
   */
  it("does not net a hold's topup-sourced portion against the fresh subscription grant", async () => {
    markerGrantedTier200Jun();
    // Aggregate only ever sums fromSubscriptionMilli — a topup-drawn hold
    // contributes 0 to it regardless of its own (larger) milliCredits.
    prisma.creditHold.aggregate.mockResolvedValue({ _sum: { fromSubscriptionMilli: 0 } });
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

    await expect(handleSubscriptionUpdated("sub_B")).resolves.toBe("synced");

    expect(prisma.billingAccount.update).toHaveBeenCalledWith({
      where: { profileId: "prof_1" },
      data: { subscriptionMilliBalance: 200 * CREDIT_SUBUNITS },
    });
  });

  /**
   * THE regression this whole split exists for (see BillingAccount's schema
   * doc comment): a renewal is a SET on subscriptionMilliBalance only —
   * topupMilliBalance must never appear in the write, so a purchased
   * top-up sitting there survives the renewal instead of being wiped out
   * by it.
   */
  it("never writes topupMilliBalance — a purchased top-up must survive the renewal untouched", async () => {
    markerGrantedTier200Jun();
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

    const call = prisma.billingAccount.update.mock.calls[0];
    expect(call).toBeDefined();
    expect(call![0].data).not.toHaveProperty("topupMilliBalance");
  });

  /**
   * THE regression this whole marker mechanism exists for: at renewal Stripe
   * fires both `invoice.paid` (plain sync, no credits) and
   * `customer.subscription.updated` as concurrent, unordered deliveries. If
   * `invoice.paid` re-syncs the mirror to the NEW period first, a
   * diff-against-mirror grant would see "nothing changed" and skip the
   * top-up. The markers are untouched by that plain sync, so the grant still
   * fires. Simulated here by the mirror (`subscription.findUnique`) already
   * showing the new period while the grant markers still show the old one.
   */
  it("still tops up at renewal even when another event re-synced the mirror to the new period first", async () => {
    // Mirror already advanced to JUL by a racing invoice.paid sync…
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
      tierId: "tier_200",
      currentPeriodStart: new Date(JUL * 1000),
      stripeCreatedAt: new Date(JUN * 1000),
    });
    // …but the grant markers still say JUN, so the top-up is owed.
    markerGrantedTier200Jun();
    prisma.billingAccount.update.mockResolvedValue({
      profileId: "prof_1",
      subscriptionMilliBalance: 200 * CREDIT_SUBUNITS,
      topupMilliBalance: 0,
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

    await expect(handleSubscriptionUpdated("sub_B")).resolves.toBe("synced");

    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "renewal_topup" }),
    });
  });

  /**
   * The regression this exists for: a downgrade activating at the same
   * moment as that cycle's renewal must still only set the balance once
   * (to the new, lower tier's credits) — labeled renewal_topup because the
   * period rolled, not upgrade_grant.
   */
  it("writes a single renewal_topup, not a double grant, when tier and period both change", async () => {
    // Was on tier_400 in JUN; downgrades to tier_200 activating at the JUL roll.
    markerRows = [{ grantedTierId: "tier_400", grantedPeriodStart: new Date(JUN * 1000) }];
    prisma.billingAccount.update.mockResolvedValue({
      profileId: "prof_1",
      subscriptionMilliBalance: 200 * CREDIT_SUBUNITS,
      topupMilliBalance: 0,
    });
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
   * must be a no-op on credits, not an accidental re-grant. The markers
   * already match the current (tier_200, JUN) state.
   */
  it("writes no CreditTransaction when neither tier nor period changed", async () => {
    markerGrantedTier200Jun();
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription({ cancel_at_period_end: true }));

    await expect(handleSubscriptionUpdated("sub_B")).resolves.toBe("synced");

    expect(prisma.creditTransaction.create).not.toHaveBeenCalled();
    expect(prisma.billingAccount.update).not.toHaveBeenCalled();
  });

  /**
   * The regression this exists for: a redelivered event (the same
   * subscription snapshot processed twice) must not double the grant — once
   * the first delivery has stamped the markers to the new state, the second
   * finds them already matching and no-ops. This exercises that property
   * directly, independent of the webhook route's StripeWebhookEvent dedupe.
   */
  it("does not double-grant when the same renewal snapshot is processed twice", async () => {
    // Start granted for (tier_200, JUN); the JUL renewal's first delivery
    // stamps the markers forward, so the second finds them matching and no-ops.
    // The shared discriminating `$queryRaw` mock serves `markerRows` for the
    // marker read and `accountRows` for the balance read.
    markerRows = [{ grantedTierId: "tier_200", grantedPeriodStart: new Date(JUN * 1000) }];
    prisma.subscription.update.mockImplementation(
      async ({ data }: { data: { grantedTierId: string; grantedPeriodStart: Date } }) => {
        markerRows = [data];
        return data;
      },
    );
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

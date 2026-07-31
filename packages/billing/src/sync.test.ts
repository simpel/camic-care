import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

const prisma = {
  subscription: { findUnique: vi.fn(), upsert: vi.fn() },
  billingAccount: { findUnique: vi.fn(), upsert: vi.fn() },
};
const subscriptionsRetrieve = vi.fn();
const checkoutSessionsRetrieve = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("./stripe", () => ({
  getStripe: () => ({
    subscriptions: { retrieve: subscriptionsRetrieve },
    checkout: { sessions: { retrieve: checkoutSessionsRetrieve } },
  }),
}));

const { syncSubscriptionRecord, syncSubscriptionById, reconcileCheckoutSession, encodeClientReferenceId } =
  await import("./sync");

const JAN = Math.floor(Date.parse("2026-01-01T00:00:00Z") / 1000);
const JUN = Math.floor(Date.parse("2026-06-01T00:00:00Z") / 1000);

/** A Stripe subscription for the single flat Payment Link price. */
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
          price: { id: "price_base", recurring: { usage_type: "licensed" } },
          current_period_start: JUN,
          current_period_end: JUN + 2_592_000,
        },
      ],
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

beforeEach(() => {
  vi.clearAllMocks();
  prisma.subscription.findUnique.mockResolvedValue(null);
  prisma.subscription.upsert.mockResolvedValue({});
  prisma.billingAccount.findUnique.mockResolvedValue(null);
  prisma.billingAccount.upsert.mockResolvedValue({});
});

describe("syncSubscriptionRecord", () => {
  it("writes the plan item's price and period", async () => {
    await expect(syncSubscriptionRecord(stripeSubscription())).resolves.toBe("synced");

    expect(prisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { profileId: "prof_1" },
        update: expect.objectContaining({
          id: "sub_B",
          status: "active",
          priceId: "price_base",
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
      stripeCreatedAt: new Date(JUN * 1000),
    });

    const stale = stripeSubscription({ id: "sub_A", created: JAN, status: "canceled" });
    await expect(syncSubscriptionRecord(stale)).resolves.toBe("superseded");

    expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it("still applies an event for the subscription currently on file", async () => {
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub_B",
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
      stripeCreatedAt: new Date(JAN * 1000),
    });

    await expect(syncSubscriptionRecord(stripeSubscription())).resolves.toBe("synced");
    expect(prisma.subscription.upsert).toHaveBeenCalled();
  });

  it("allows the write when the row predates stripeCreatedAt being recorded", async () => {
    prisma.subscription.findUnique.mockResolvedValue({ id: "sub_A", stripeCreatedAt: null });

    await expect(syncSubscriptionRecord(stripeSubscription())).resolves.toBe("synced");
    expect(prisma.subscription.upsert).toHaveBeenCalled();
  });
});

describe("syncSubscriptionById", () => {
  it("re-fetches from Stripe rather than trusting a webhook payload", async () => {
    subscriptionsRetrieve.mockResolvedValue(stripeSubscription());

    await expect(syncSubscriptionById("sub_B")).resolves.toBe("synced");
    expect(subscriptionsRetrieve).toHaveBeenCalledWith("sub_B");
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
      client_reference_id: encodeClientReferenceId("prof_1", "/you/sessions/some-slug"),
      customer: "cus_1",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "synced",
      returnPath: "/you/sessions/some-slug",
    });
  });

  it("falls back to /you/billing for a malformed return path", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_1",
      status: "complete",
      client_reference_id: "prof_1__not-valid-base64url-path",
      customer: "cus_1",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "synced",
      returnPath: "/you/billing",
    });
  });

  it("falls back to /you/billing rather than following an off-site return path", async () => {
    checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_1",
      status: "complete",
      client_reference_id: encodeClientReferenceId("prof_1", "https://evil.example/phish"),
      customer: "cus_1",
      subscription: stripeSubscription(),
    });

    await expect(reconcileCheckoutSession("cs_1", "prof_1")).resolves.toMatchObject({
      outcome: "synced",
      returnPath: "/you/billing",
    });
  });

  /**
   * A Payment Link checkout is the backend's first contact with this
   * customer — there's no prior backend-created Checkout Session to have
   * already created the BillingAccount row.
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

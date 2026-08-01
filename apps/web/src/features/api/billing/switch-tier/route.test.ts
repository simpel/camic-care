import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * scheduled-downgrade-unchanged (docs/plans/credits-billing-migration.md,
 * "Local test plan"): a downgrade must not touch local `Subscription`/
 * `BillingAccount` state at all — only `switchTier`'s Stripe call (a
 * `SubscriptionSchedule`, applied at period end) — until the period actually
 * rolls over and the `customer.subscription.updated` webhook's renewal-topup
 * rule fires. `switchTier` itself (packages/billing/src/checkout.ts) has no
 * Prisma dependency at all, so that half is already structurally guaranteed;
 * what this test pins down is the route layer, which does read Prisma
 * (current tier/subscription) but must never *write* it for either
 * direction — the actual credits/Subscription mutation is deliberately left
 * to the webhook (see "Switch tier" in the plan), so an optimistic write here
 * would race it.
 */

const subscriptionFindUnique = vi.fn();
const priceTierFindUnique = vi.fn();
const subscriptionUpdate = vi.fn();
const billingAccountUpdate = vi.fn();
const switchTier = vi.fn();
const stripeSubscriptionsRetrieve = vi.fn();
const getSession = vi.fn();

vi.mock("@repo/db", () => ({
  prisma: {
    subscription: { findUnique: subscriptionFindUnique, update: subscriptionUpdate },
    priceTier: { findUnique: priceTierFindUnique },
    billingAccount: { update: billingAccountUpdate },
  },
}));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));
vi.mock("@repo/billing", () => ({
  switchTier,
  getStripe: () => ({ subscriptions: { retrieve: stripeSubscriptionsRetrieve } }),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: getSession } } }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));

const { POST } = await import("../../../../../app/api/billing/switch-tier/route");

function request(body: unknown) {
  return new Request("https://example.com/api/billing/switch-tier", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

const TIER_200 = { id: "tier_200", stripePriceId: "price_200", unitAmountCents: 199, active: true };
const TIER_100 = { id: "tier_100", stripePriceId: "price_100", unitAmountCents: 99, active: true };

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockResolvedValue({ user: { id: "user_1", isAnonymous: false } });
  subscriptionFindUnique.mockResolvedValue({
    id: "sub_1",
    profileId: "prof_1",
    status: "active",
    tierId: TIER_200.id,
    tier: TIER_200,
  });
  stripeSubscriptionsRetrieve.mockResolvedValue({
    items: { data: [{ id: "si_1", price: { id: "price_200" } }] },
  });
  switchTier.mockResolvedValue({ id: "sub_sched_1" });
});

describe("POST /api/billing/switch-tier — downgrade", () => {
  it("calls switchTier with direction downgrade but writes nothing locally", async () => {
    priceTierFindUnique.mockResolvedValue(TIER_100);

    const res = await POST(request({ tierId: TIER_100.id }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ direction: "downgrade" });
    expect(switchTier).toHaveBeenCalledWith(
      expect.objectContaining({ direction: "downgrade", newPriceId: "price_100" }),
    );

    // The bug this guards against: a downgrade taking effect locally before
    // the period actually rolls over. Only the webhook
    // (`customer.subscription.updated` -> `handleSubscriptionUpdated`) is
    // allowed to write these — never this endpoint, for either direction.
    expect(subscriptionUpdate).not.toHaveBeenCalled();
    expect(billingAccountUpdate).not.toHaveBeenCalled();
  });
});

describe("POST /api/billing/switch-tier — upgrade", () => {
  it("calls switchTier with direction upgrade but still writes nothing locally", async () => {
    const TIER_400 = { id: "tier_400", stripePriceId: "price_400", unitAmountCents: 764, active: true };
    priceTierFindUnique.mockResolvedValue(TIER_400);

    const res = await POST(request({ tierId: TIER_400.id }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ direction: "upgrade" });
    expect(switchTier).toHaveBeenCalledWith(
      expect.objectContaining({ direction: "upgrade", newPriceId: "price_400" }),
    );

    // Immediate upgrades are also credited asynchronously off the webhook,
    // not written optimistically here (see "Switch tier" in the plan) — the
    // same guard applies to both directions.
    expect(subscriptionUpdate).not.toHaveBeenCalled();
    expect(billingAccountUpdate).not.toHaveBeenCalled();
  });
});

describe("POST /api/billing/switch-tier — guards", () => {
  it("rejects an anonymous session before ever reaching Stripe", async () => {
    getSession.mockResolvedValue({ user: { id: "user_1", isAnonymous: true } });

    const res = await POST(request({ tierId: TIER_100.id }));

    expect(res.status).toBe(403);
    expect(switchTier).not.toHaveBeenCalled();
  });

  it("rejects a request with no active subscription", async () => {
    subscriptionFindUnique.mockResolvedValue(null);
    priceTierFindUnique.mockResolvedValue(TIER_100);

    const res = await POST(request({ tierId: TIER_100.id }));

    expect(res.status).toBe(409);
    expect(switchTier).not.toHaveBeenCalled();
  });
});
